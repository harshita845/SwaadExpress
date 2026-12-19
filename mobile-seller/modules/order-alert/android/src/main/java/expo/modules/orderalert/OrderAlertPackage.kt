package expo.modules.orderalert

import android.app.Activity
import android.app.Application
import android.content.Context
import android.os.Bundle
import expo.modules.core.interfaces.ApplicationLifecycleListener
import expo.modules.core.interfaces.Package

/**
 * Registers [AppVisibility] when the application starts (also when FCM starts the process with no
 * activity), so the messaging service always knows whether a screen of the app is on top.
 */
class OrderAlertPackage : Package {
  override fun createApplicationLifecycleListeners(context: Context?): List<ApplicationLifecycleListener> =
    listOf(object : ApplicationLifecycleListener {
      override fun onCreate(application: Application) {
        AppVisibility.register(application)
      }
    })
}

/** Counts resumed activities of this app. */
object AppVisibility : Application.ActivityLifecycleCallbacks {
  @Volatile private var registered = false
  @Volatile private var resumed = 0

  fun register(application: Application) {
    if (registered) return
    registered = true
    application.registerActivityLifecycleCallbacks(this)
  }

  /** True while one of the app's screens is in the foreground. */
  val isForeground: Boolean get() = resumed > 0

  override fun onActivityResumed(activity: Activity) {
    resumed += 1
    // In the app the in-app popup replaces the overlay card; the ring keeps going until the order
    // is accepted / rejected / muted in the app (it calls stopAll / cancel) or the window ends.
    OrderAlertService.visibilityChanged()
  }

  override fun onActivityPaused(activity: Activity) {
    resumed = (resumed - 1).coerceAtLeast(0)
  }

  override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) {}
  override fun onActivityStarted(activity: Activity) {}
  override fun onActivityStopped(activity: Activity) {
    // Left the app (home / another app) while still ringing: bring the overlay card back.
    if (resumed == 0) OrderAlertService.visibilityChanged()
  }
  override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) {}
  override fun onActivityDestroyed(activity: Activity) {}
}
