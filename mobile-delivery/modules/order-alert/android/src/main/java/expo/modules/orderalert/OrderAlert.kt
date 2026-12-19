package expo.modules.orderalert

import android.content.Context
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Bundle

/** One ringing alert, built from the FCM data map the backend sends (orderAlert.service.js). */
data class OrderAlert(
  val orderId: String,
  val kind: String, // "restaurant_order" | "delivery_offer" | "grocery_offer" | "grocery_return"
  val amount: String,
  val displayOrderId: String,
  val itemCount: String,
  val itemsSummary: String,
  val customerName: String,
  val dropKm: String,
  val collectCash: Boolean,
  val pickupName: String,
  val pickupAddress: String,
  val dropAddress: String,
  val title: String,
  val body: String,
  val ringSeconds: Int,
  val receivedAt: Long,
) {
  val deadline: Long get() = receivedAt + ringSeconds * 1000L
  val isGrocery: Boolean get() = kind == "grocery_offer" || kind == "grocery_return"
  // Grocery offers are rider offers too: same card, Reject / Accept, own header.
  val isDelivery: Boolean get() = kind == "delivery_offer" || isGrocery
  val header: String get() = when (kind) {
    "grocery_offer" -> "NEW GROCERY DELIVERY"
    "grocery_return" -> "GROCERY RETURN PICKUP"
    "delivery_offer" -> "NEW FOOD DELIVERY"
    else -> "NEW FOOD ORDER"
  }

  fun secondsLeft(now: Long = System.currentTimeMillis()): Int =
    ((deadline - now + 999) / 1000).toInt().coerceAtLeast(0)

  fun toBundle(): Bundle = Bundle().apply {
    putString("orderId", orderId)
    putString("kind", kind)
    putString("amount", amount)
    putString("displayOrderId", displayOrderId)
    putString("itemCount", itemCount)
    putString("itemsSummary", itemsSummary)
    putString("customerName", customerName)
    putString("dropKm", dropKm)
    putBoolean("collectCash", collectCash)
    putString("pickupName", pickupName)
    putString("pickupAddress", pickupAddress)
    putString("dropAddress", dropAddress)
    putString("title", title)
    putString("body", body)
    putInt("ringSeconds", ringSeconds)
    putLong("receivedAt", receivedAt)
  }

  companion object {
    fun fromData(data: Map<String, String>, now: Long = System.currentTimeMillis()): OrderAlert? {
      val orderId = (data["orderMongoId"] ?: data["orderId"]).orEmpty().trim()
      if (orderId.isEmpty()) return null
      val kind = data["alertKind"].orEmpty().ifEmpty { "restaurant_order" }
      val defaultSeconds = if (kind == "delivery_offer" || kind.startsWith("grocery_")) 60 else 180
      return OrderAlert(
        orderId = orderId,
        kind = kind,
        amount = data["amount"].orEmpty(),
        displayOrderId = data["displayOrderId"].orEmpty(),
        itemCount = data["itemCount"].orEmpty(),
        itemsSummary = data["itemsSummary"].orEmpty(),
        customerName = data["customerName"].orEmpty(),
        dropKm = data["dropKm"].orEmpty(),
        collectCash = data["collectCash"] == "1",
        pickupName = data["pickupName"].orEmpty(),
        pickupAddress = data["pickupAddress"].orEmpty(),
        dropAddress = data["dropAddress"].orEmpty(),
        title = data["title"].orEmpty(),
        body = data["body"].orEmpty(),
        ringSeconds = data["ringSeconds"]?.toIntOrNull()?.coerceIn(10, 180) ?: defaultSeconds,
        receivedAt = now,
      )
    }

    fun fromBundle(b: Bundle?): OrderAlert? {
      if (b == null) return null
      val orderId = b.getString("orderId").orEmpty()
      if (orderId.isEmpty()) return null
      return OrderAlert(
        orderId = orderId,
        kind = b.getString("kind").orEmpty(),
        amount = b.getString("amount").orEmpty(),
        displayOrderId = b.getString("displayOrderId").orEmpty(),
        itemCount = b.getString("itemCount").orEmpty(),
        itemsSummary = b.getString("itemsSummary").orEmpty(),
        customerName = b.getString("customerName").orEmpty(),
        dropKm = b.getString("dropKm").orEmpty(),
        collectCash = b.getBoolean("collectCash"),
        pickupName = b.getString("pickupName").orEmpty(),
        pickupAddress = b.getString("pickupAddress").orEmpty(),
        dropAddress = b.getString("dropAddress").orEmpty(),
        title = b.getString("title").orEmpty(),
        body = b.getString("body").orEmpty(),
        ringSeconds = b.getInt("ringSeconds", 60),
        receivedAt = b.getLong("receivedAt", System.currentTimeMillis()),
      )
    }
  }
}

/** Per-app settings written into <application> meta-data by app.plugin.js. */
object OrderAlertConfig {
  private const val PREFIX = "expo.modules.orderalert."

  private fun meta(context: Context): Bundle? = try {
    context.packageManager
      .getApplicationInfo(context.packageName, PackageManager.GET_META_DATA)
      .metaData
  } catch (e: Exception) {
    null
  }

  /** Deep-link scheme of the app, e.g. "swaadexpress-restaurant". */
  fun scheme(context: Context): String =
    meta(context)?.getString(PREFIX + "SCHEME").orEmpty().ifEmpty { context.packageName }

  /** res/raw name of the ringtone, e.g. "restaurant_order_ring". */
  fun soundResId(context: Context): Int {
    val name = meta(context)?.getString(PREFIX + "SOUND").orEmpty()
    if (name.isEmpty()) return 0
    return context.resources.getIdentifier(name, "raw", context.packageName)
  }

  /**
   * swaadexpress-restaurant://order-alert?action=accept&orderId=...&kind=...
   * The app's src/app/order-alert.js route performs the action with the logged-in session.
   */
  fun actionUri(context: Context, action: String, alert: OrderAlert): Uri =
    Uri.Builder()
      .scheme(scheme(context))
      .authority("order-alert")
      .appendQueryParameter("action", action)
      .appendQueryParameter("orderId", alert.orderId)
      .appendQueryParameter("kind", alert.kind)
      .build()
}
