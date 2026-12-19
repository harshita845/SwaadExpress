package expo.modules.orderalert

import android.content.ActivityNotFoundException
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** JS API (modules/order-alert/index.js): permission checks, settings shortcuts, stop ringing. */
class OrderAlertModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw IllegalStateException("React context is not available")

  override fun definition() = ModuleDefinition {
    Name("OrderAlert")

    OnCreate {
      appContext.reactContext?.applicationContext?.let { ctx ->
        (ctx as? android.app.Application)?.let { AppVisibility.register(it) }
      }
    }

    Function("isSupported") { true }

    Function("canDrawOverlays") { Settings.canDrawOverlays(context) }

    Function("isIgnoringBatteryOptimizations") {
      val pm = context.getSystemService(Context.POWER_SERVICE) as PowerManager
      pm.isIgnoringBatteryOptimizations(context.packageName)
    }

    Function("manufacturer") { Build.MANUFACTURER.orEmpty().lowercase() }

    Function("openOverlaySettings") {
      open(
        Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:${context.packageName}")),
        appDetails(),
      )
    }

    Function("openBatterySettings") {
      open(
        Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:${context.packageName}")),
        Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS),
      )
    }

    // Xiaomi / Oppo / Vivo / Realme / Huawei kill closed apps unless "Autostart" is on, and then
    // FCM messages never reach them. Opens the vendor screen when there is one.
    Function("openAutostartSettings") {
      val candidates = listOf(
        ComponentName("com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity"),
        ComponentName("com.coloros.safecenter", "com.coloros.safecenter.permission.startup.StartupAppListActivity"),
        ComponentName("com.coloros.safecenter", "com.coloros.safecenter.startupapp.StartupAppListActivity"),
        ComponentName("com.oppo.safe", "com.oppo.safe.permission.startup.StartupAppListActivity"),
        ComponentName("com.vivo.permissionmanager", "com.vivo.permissionmanager.activity.BgStartUpManagerActivity"),
        ComponentName("com.iqoo.secure", "com.iqoo.secure.ui.phoneoptimize.AddWhiteListActivity"),
        ComponentName("com.huawei.systemmanager", "com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity"),
        ComponentName("com.huawei.systemmanager", "com.huawei.systemmanager.optimize.process.ProtectActivity"),
        ComponentName("com.letv.android.letvsafe", "com.letv.android.letvsafe.AutobootManageActivity"),
        ComponentName("com.asus.mobilemanager", "com.asus.mobilemanager.entry.FunctionActivity"),
      )
      for (component in candidates) {
        val intent = Intent().setComponent(component).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        if (intent.resolveActivity(context.packageManager) != null) {
          try {
            context.startActivity(intent)
            return@Function true
          } catch (_: Exception) {
          }
        }
      }
      open(appDetails())
      false
    }

    Function("openNotificationSettings") {
      open(
        Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName),
        appDetails(),
      )
    }

    // Start ringing for an order the app learned about itself (socket / poll), with the same
    // fields as the FCM data (orderMongoId, alertKind, amount, displayOrderId, itemCount, ...).
    Function("start") { data: Map<String, Any?> ->
      val strings = data.mapNotNull { (k, v) -> v?.let { k to it.toString() } }.toMap()
      val alert = OrderAlert.fromData(strings) ?: return@Function false
      OrderAlertService.show(context, alert)
      true
    }

    Function("stopAll") { OrderAlertService.stopAll(context, "js") }

    Function("cancel") { orderId: String -> OrderAlertService.cancel(context, orderId) }

    Function("activeOrderIds") { OrderAlertService.activeOrderIds() }
  }

  private fun appDetails(): Intent =
    Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${context.packageName}"))

  private fun open(vararg intents: Intent): Boolean {
    for (intent in intents) {
      try {
        context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        return true
      } catch (_: ActivityNotFoundException) {
      } catch (_: SecurityException) {
      }
    }
    return false
  }
}
