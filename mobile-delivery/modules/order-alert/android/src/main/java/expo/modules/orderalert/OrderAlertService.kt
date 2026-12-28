package expo.modules.orderalert

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.ContentResolver
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.PixelFormat
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.provider.Settings
import android.util.Log
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat

/**
 * Rings for new orders (app closed, in the background, or open) until the order is accepted,
 * rejected, muted, cancelled/taken (order_alert_cancel push / the app calls cancel or stopAll), or
 * the alert window (180 s restaurant / 60 s rider) runs out. The overlay card is shown only while
 * the app is not on screen; in the app its own popup is shown instead.
 *
 * Foreground service of type shortService (no Play Console declaration needed, 3 min limit, which
 * covers the longest alert window). It may be started from the background because it is started
 * while handling a high-priority FCM message.
 */
class OrderAlertService : Service() {
  private val main = Handler(Looper.getMainLooper())
  private val alerts = LinkedHashMap<String, OrderAlert>()
  private var player: MediaPlayer? = null
  private var muted = false
  private var card: OrderAlertCard? = null
  private var cardShownFor: String? = null

  private val tick = object : Runnable {
    override fun run() {
      val now = System.currentTimeMillis()
      val expired = alerts.values.filter { it.deadline <= now }.map { it.orderId }
      expired.forEach { removeAlert(it, notifyApp = false) }
      if (alerts.isEmpty()) return
      card?.updateCountdown(current()?.secondsLeft(now) ?: 0, alerts.size)
      main.postDelayed(this, 1000)
    }
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    instance = this
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    when (intent?.action) {
      ACTION_MUTE -> {
        setMuted(!muted)
        return START_NOT_STICKY
      }
      ACTION_SHOW -> {
        val alert = OrderAlert.fromBundle(intent.getBundleExtra(EXTRA_ALERT))
        // startForeground must run for every startForegroundService() call, even a duplicate.
        val shown = alert ?: current()
        if (shown == null) {
          stopSelf()
          return START_NOT_STICKY
        }
        goForeground(shown)
        if (alert != null) addAlert(alert)
      }
    }
    if (alerts.isEmpty()) stopSelf()
    return START_NOT_STICKY
  }

  // shortService time limit (Android 14+): stop cleanly.
  override fun onTimeout(startId: Int) {
    stopEverything()
  }

  override fun onDestroy() {
    main.removeCallbacksAndMessages(null)
    stopRing()
    hideCard()
    instance = null
    super.onDestroy()
  }

  // ---------------- alerts ----------------

  private fun current(): OrderAlert? = alerts.values.firstOrNull()

  private fun addAlert(alert: OrderAlert) {
    // The push and the app both report an order: ring once. But riders get an open offer again every round
    // (food 60 s, grocery 30 s), often just before the old alert ends: then ring on for the new round.
    val old = alerts[alert.orderId]
    if (old != null && (!alert.isDelivery || alert.deadline <= old.deadline)) return
    if (alert.deadline <= System.currentTimeMillis()) return
    alerts[alert.orderId] = alert
    render()
    startRing()
    main.removeCallbacks(tick)
    main.post(tick)
  }

  fun removeAlert(orderId: String, notifyApp: Boolean = false) {
    if (alerts.remove(orderId) == null) return
    if (alerts.isEmpty()) {
      stopEverything()
    } else {
      render()
    }
  }

  fun stopEverything() {
    alerts.clear()
    main.removeCallbacksAndMessages(null)
    stopRing()
    hideCard()
    ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
    notificationManager().cancel(NOTIFICATION_ID)
    stopSelf()
  }

  private fun render() {
    val alert = current() ?: return
    notificationManager().notify(NOTIFICATION_ID, buildNotification(this, alert, alerts.size, muted))
    showCard(alert)
  }

  private fun setMuted(value: Boolean) {
    muted = value
    if (muted) stopRing() else startRing()
    card?.setMuted(muted)
    current()?.let { notificationManager().notify(NOTIFICATION_ID, buildNotification(this, it, alerts.size, muted)) }
  }

  // ---------------- foreground ----------------

  private fun goForeground(alert: OrderAlert) {
    val notification = buildNotification(this, alert, maxOf(1, alerts.size), muted)
    val type = if (Build.VERSION.SDK_INT >= 34) ServiceInfo.FOREGROUND_SERVICE_TYPE_SHORT_SERVICE else 0
    ServiceCompat.startForeground(this, NOTIFICATION_ID, notification, type)
  }

  // ---------------- sound + vibration ----------------

  private fun startRing() {
    if (muted) return
    if (player == null) {
      try {
        val resId = OrderAlertConfig.soundResId(this)
        val uri = if (resId != 0) rawUri(this, resId) else Settings.System.DEFAULT_RINGTONE_URI
        player = MediaPlayer().apply {
          // Alarm stream: plays at alarm volume even when the phone is on silent / vibrate.
          setAudioAttributes(
            AudioAttributes.Builder()
              .setUsage(AudioAttributes.USAGE_ALARM)
              .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
              .build(),
          )
          setDataSource(this@OrderAlertService, uri)
          isLooping = true
          setWakeMode(this@OrderAlertService, PowerManager.PARTIAL_WAKE_LOCK)
          prepare()
          start()
        }
      } catch (e: Exception) {
        Log.w(TAG, "ring failed", e)
        player = null
      }
    }
    vibrate()
  }

  private fun stopRing() {
    try {
      player?.stop()
    } catch (_: Exception) {
    }
    player?.release()
    player = null
    vibrator()?.cancel()
  }

  private fun vibrator(): Vibrator? =
    if (Build.VERSION.SDK_INT >= 31) {
      (getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager)?.defaultVibrator
    } else {
      @Suppress("DEPRECATION")
      getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
    }

  private fun vibrate() {
    val v = vibrator() ?: return
    val pattern = longArrayOf(0, 600, 400, 600, 1400)
    try {
      v.vibrate(VibrationEffect.createWaveform(pattern, 0))
    } catch (_: Exception) {
    }
  }

  // ---------------- overlay card ----------------

  /** App opened / left: hide the card in the app, show it again outside. */
  fun onVisibilityChanged() {
    if (AppVisibility.isForeground) hideCard() else current()?.let { showCard(it) }
  }

  private fun showCard(alert: OrderAlert) {
    if (AppVisibility.isForeground) {
      hideCard()
      return
    }
    if (!Settings.canDrawOverlays(this)) return
    val wm = getSystemService(Context.WINDOW_SERVICE) as WindowManager
    if (card != null && cardShownFor == alert.orderId) {
      card?.updateCountdown(alert.secondsLeft(), alerts.size)
      return
    }
    hideCard()
    val view = OrderAlertCard(this, alert, muted) { action -> onCardAction(alert, action) }
    val params = WindowManager.LayoutParams(
      WindowManager.LayoutParams.MATCH_PARENT,
      WindowManager.LayoutParams.WRAP_CONTENT,
      WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
      WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
        WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or
        WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
        WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON,
      PixelFormat.TRANSLUCENT,
    ).apply {
      gravity = Gravity.TOP
      y = statusBarHeight()
    }
    try {
      wm.addView(view, params)
      card = view
      cardShownFor = alert.orderId
      view.updateCountdown(alert.secondsLeft(), alerts.size)
    } catch (e: Exception) {
      Log.w(TAG, "overlay failed", e)
      card = null
      cardShownFor = null
    }
  }

  private fun hideCard() {
    val view: View = card ?: return
    try {
      (getSystemService(Context.WINDOW_SERVICE) as WindowManager).removeView(view)
    } catch (_: Exception) {
    }
    card = null
    cardShownFor = null
  }

  private fun statusBarHeight(): Int {
    val id = resources.getIdentifier("status_bar_height", "dimen", "android")
    return if (id > 0) resources.getDimensionPixelSize(id) else 0
  }

  private fun onCardAction(alert: OrderAlert, action: String) {
    when (action) {
      "mute" -> setMuted(!muted)
      else -> {
        // accept / reject / view: open the app on the order-alert route, which runs the action
        // with the logged-in session. Opening the app also stops this alert (AppVisibility).
        try {
          startActivity(openAppIntent(this, action, alert))
        } catch (e: Exception) {
          Log.w(TAG, "open app failed", e)
        }
        removeAlert(alert.orderId)
      }
    }
  }

  companion object {
    private const val TAG = "OrderAlert"
    const val ACTION_SHOW = "expo.modules.orderalert.SHOW"
    const val ACTION_MUTE = "expo.modules.orderalert.MUTE"
    const val EXTRA_ALERT = "alert"
    const val NOTIFICATION_ID = 0x5E0A1
    const val CHANNEL_ID = "order_alerts_v1"
    const val FALLBACK_CHANNEL_ID = "order_alerts_ring_v1"

    @Volatile var instance: OrderAlertService? = null
    private val mainHandler = Handler(Looper.getMainLooper())

    fun show(context: Context, alert: OrderAlert) {
      val intent = Intent(context, OrderAlertService::class.java)
        .setAction(ACTION_SHOW)
        .putExtra(EXTRA_ALERT, alert.toBundle())
      try {
        ContextCompat.startForegroundService(context, intent)
      } catch (e: Exception) {
        // Background start refused (e.g. FCM message deprioritised): a ringing notification instead.
        Log.w(TAG, "foreground service refused, using ringing notification", e)
        postFallbackNotification(context, alert)
      }
    }

    fun cancel(context: Context, orderId: String) {
      if (orderId.isEmpty()) return
      mainHandler.post {
        instance?.removeAlert(orderId)
        cancelFallback(context, orderId)
      }
    }

    fun stopAll(context: Context, reason: String = "") {
      mainHandler.post {
        instance?.stopEverything()
        notificationManager(context).cancel(NOTIFICATION_ID)
      }
    }

    fun visibilityChanged() {
      mainHandler.post { instance?.onVisibilityChanged() }
    }

    fun activeOrderIds(): List<String> = instance?.alerts?.keys?.toList() ?: emptyList()

    private fun notificationManager(context: Context) =
      context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

    private fun rawUri(context: Context, resId: Int): Uri =
      Uri.parse("${ContentResolver.SCHEME_ANDROID_RESOURCE}://${context.packageName}/$resId")

    fun openAppIntent(context: Context, action: String, alert: OrderAlert): Intent =
      Intent(Intent.ACTION_VIEW, OrderAlertConfig.actionUri(context, action, alert))
        .setPackage(context.packageName)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)

    private fun pendingOpen(context: Context, action: String, alert: OrderAlert): PendingIntent =
      PendingIntent.getActivity(
        context,
        (alert.orderId + action).hashCode(),
        openAppIntent(context, action, alert),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      )

    private fun smallIcon(context: Context): Int {
      val id = context.resources.getIdentifier("notification_icon", "drawable", context.packageName)
      return if (id != 0) id else context.applicationInfo.icon
    }

    private fun ensureChannel(context: Context) {
      if (Build.VERSION.SDK_INT < 26) return
      val nm = notificationManager(context)
      if (nm.getNotificationChannel(CHANNEL_ID) != null) return
      // The service plays the ringtone itself, so this channel is silent (no double sound).
      val channel = NotificationChannel(CHANNEL_ID, "New order alerts", NotificationManager.IMPORTANCE_HIGH).apply {
        description = "Rings for new orders until you accept or reject them"
        setSound(null, null)
        enableVibration(false)
        lockscreenVisibility = Notification.VISIBILITY_PUBLIC
        setBypassDnd(true)
      }
      nm.createNotificationChannel(channel)
    }

    fun titleOf(alert: OrderAlert): String {
      val amount = if (alert.amount.isNotEmpty()) "  ₹${alert.amount}" else ""
      return alert.header + amount
    }

    fun summaryOf(alert: OrderAlert): String =
      if (alert.isDelivery) {
        listOf(
          if (alert.dropKm.isNotEmpty()) "${alert.dropKm} km drop" else "",
          if (alert.collectCash) "Collect cash" else "",
          if (alert.pickupName.isNotEmpty()) "Pickup: ${alert.pickupName}" else "",
        ).filter { it.isNotEmpty() }.joinToString(" · ").ifEmpty { alert.body }
      } else {
        listOf(
          if (alert.displayOrderId.isNotEmpty()) "#${alert.displayOrderId}" else "",
          alert.itemCount.toIntOrNull()?.let { if (it == 1) "1 item" else "$it items" } ?: "",
          alert.customerName,
        ).filter { it.isNotEmpty() }.joinToString(" · ").ifEmpty { alert.body }
      }

    private fun detailsOf(alert: OrderAlert): String =
      if (alert.isDelivery) {
        "PICKUP: ${listOf(alert.pickupName, alert.pickupAddress).filter { it.isNotEmpty() }.joinToString(", ")}\n" +
          "DROP: ${alert.dropAddress}"
      } else {
        alert.itemsSummary
      }

    fun buildNotification(context: Context, alert: OrderAlert, count: Int, muted: Boolean): Notification {
      ensureChannel(context)
      val more = if (count > 1) "  (+${count - 1} more)" else ""
      val builder = NotificationCompat.Builder(context, CHANNEL_ID)
        .setSmallIcon(smallIcon(context))
        .setColor(0xFF0E9F6E.toInt())
        .setContentTitle(titleOf(alert) + more)
        .setContentText(summaryOf(alert))
        .setStyle(NotificationCompat.BigTextStyle().bigText(summaryOf(alert) + "\n" + detailsOf(alert)))
        .setPriority(NotificationCompat.PRIORITY_MAX)
        .setCategory(NotificationCompat.CATEGORY_ALARM)
        .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
        .setOngoing(true)
        .setOnlyAlertOnce(true)
        .setSilent(true)
        .setWhen(alert.deadline)
        .setShowWhen(true)
        .setUsesChronometer(true)
        .setChronometerCountDown(true)
        .setContentIntent(pendingOpen(context, "view", alert))
      if (alert.isDelivery) {
        builder.addAction(0, "Reject", pendingOpen(context, "reject", alert))
        builder.addAction(0, "Accept", pendingOpen(context, "accept", alert))
      } else {
        val mute = PendingIntent.getService(
          context,
          NOTIFICATION_ID,
          Intent(context, OrderAlertService::class.java).setAction(ACTION_MUTE),
          PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        builder.addAction(0, if (muted) "Unmute" else "Mute", mute)
        builder.addAction(0, "View", pendingOpen(context, "view", alert))
        builder.addAction(0, "Accept", pendingOpen(context, "accept", alert))
      }
      return builder.build()
    }

    // ---- fallback: no foreground service allowed -> notification whose sound repeats (FLAG_INSISTENT)

    private fun fallbackId(orderId: String) = orderId.hashCode()

    private fun postFallbackNotification(context: Context, alert: OrderAlert) {
      try {
        val nm = notificationManager(context)
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(FALLBACK_CHANNEL_ID) == null) {
          val resId = OrderAlertConfig.soundResId(context)
          val sound = if (resId != 0) rawUri(context, resId) else Settings.System.DEFAULT_RINGTONE_URI
          nm.createNotificationChannel(
            NotificationChannel(FALLBACK_CHANNEL_ID, "New order alerts (ringing)", NotificationManager.IMPORTANCE_HIGH).apply {
              setSound(
                sound,
                AudioAttributes.Builder()
                  .setUsage(AudioAttributes.USAGE_ALARM)
                  .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                  .build(),
              )
              enableVibration(true)
              vibrationPattern = longArrayOf(0, 600, 400, 600)
              lockscreenVisibility = Notification.VISIBILITY_PUBLIC
              setBypassDnd(true)
            },
          )
        }
        val n = NotificationCompat.Builder(context, FALLBACK_CHANNEL_ID)
          .setSmallIcon(smallIcon(context))
          .setColor(0xFF0E9F6E.toInt())
          .setContentTitle(titleOf(alert))
          .setContentText(summaryOf(alert))
          .setStyle(NotificationCompat.BigTextStyle().bigText(summaryOf(alert) + "\n" + detailsOf(alert)))
          .setPriority(NotificationCompat.PRIORITY_MAX)
          .setCategory(NotificationCompat.CATEGORY_ALARM)
          .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
          .setAutoCancel(true)
          .setTimeoutAfter(alert.ringSeconds * 1000L)
          .setContentIntent(pendingOpen(context, "view", alert))
          .addAction(0, if (alert.isDelivery) "Reject" else "View", pendingOpen(context, if (alert.isDelivery) "reject" else "view", alert))
          .addAction(0, "Accept", pendingOpen(context, "accept", alert))
          .build()
        n.flags = n.flags or Notification.FLAG_INSISTENT
        nm.notify(fallbackId(alert.orderId), n)
      } catch (e: Exception) {
        Log.w(TAG, "fallback notification failed", e)
      }
    }

    private fun cancelFallback(context: Context, orderId: String) {
      notificationManager(context).cancel(fallbackId(orderId))
    }
  }

  private fun notificationManager() = Companion.notificationManager(this)
}
