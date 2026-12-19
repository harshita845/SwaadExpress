package expo.modules.orderalert

import android.util.Log
import com.google.firebase.messaging.RemoteMessage
import expo.modules.notifications.service.ExpoFirebaseMessagingService

/**
 * Replaces expo-notifications' FCM service (app.plugin.js removes that one from the manifest) and
 * extends it, so every message that is not an order alert is handled exactly as before.
 *
 * - data.alert == "ring" (new order / delivery offer): [OrderAlertService] rings (alarm stream,
 *     looping) and posts the notification in every state. App closed/background -> plus the overlay
 *     card. App on screen -> no overlay; the message is also handed to expo-notifications so the
 *     app opens its own in-app popup (the app hides the duplicate system banner).
 * - data.type == "order_alert_cancel": stop ringing for that order (accepted elsewhere, taken, cancelled).
 */
class OrderAlertMessagingService : ExpoFirebaseMessagingService() {
  override fun onMessageReceived(remoteMessage: RemoteMessage) {
    val data = remoteMessage.data
    try {
      if (data["type"] == "order_alert_cancel") {
        OrderAlertService.cancel(applicationContext, data["orderId"].orEmpty())
        return
      }
      if (data["alert"] == "ring") {
        val alert = OrderAlert.fromData(data)
        if (alert != null) {
          OrderAlertService.show(applicationContext, alert)
          if (AppVisibility.isForeground) super.onMessageReceived(remoteMessage)
          return
        }
      }
    } catch (e: Exception) {
      Log.w(TAG, "order alert handling failed", e)
    }
    super.onMessageReceived(remoteMessage)
  }

  companion object {
    private const val TAG = "OrderAlert"
  }
}
