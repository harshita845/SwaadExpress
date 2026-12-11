package expo.modules.orderalert

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.text.TextUtils
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView

/**
 * The "NEW FOOD ORDER" / "NEW FOOD DELIVERY" card drawn over other apps:
 *   green header + countdown pill, amount, details, and the action buttons
 *   (restaurant: Mute · View · Accept, rider: Reject · Accept).
 */
@SuppressLint("ViewConstructor", "SetTextI18n")
class OrderAlertCard(
  context: Context,
  private val alert: OrderAlert,
  muted: Boolean,
  private val onAction: (String) -> Unit,
) : FrameLayout(context) {
  private val headerTitle: TextView
  private val countdown: TextView
  private var muteButton: TextView? = null

  private fun dp(v: Float): Int = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, resources.displayMetrics).toInt()
  private fun dp(v: Int): Int = dp(v.toFloat())

  init {
    setPadding(dp(10), dp(8), dp(10), dp(8))
    clipToPadding = false

    val card = LinearLayout(context).apply {
      orientation = LinearLayout.VERTICAL
      background = GradientDrawable().apply {
        setColor(Color.WHITE)
        cornerRadius = dp(26).toFloat()
      }
      elevation = dp(10).toFloat()
      clipToOutline = true
      isClickable = true
      setOnClickListener { onAction("view") }
    }

    // ---- header ----
    val header = LinearLayout(context).apply {
      orientation = LinearLayout.HORIZONTAL
      gravity = Gravity.CENTER_VERTICAL
      setPadding(dp(22), dp(16), dp(16), dp(16))
      background = GradientDrawable(
        GradientDrawable.Orientation.LEFT_RIGHT,
        intArrayOf(Color.parseColor("#0B8A61"), Color.parseColor("#14B884")),
      ).apply {
        cornerRadii = floatArrayOf(dp(26f).toFloat(), dp(26f).toFloat(), dp(26f).toFloat(), dp(26f).toFloat(), 0f, 0f, 0f, 0f)
      }
    }
    headerTitle = TextView(context).apply {
      text = alert.header
      setTextColor(Color.WHITE)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 17f)
      typeface = Typeface.DEFAULT_BOLD
      letterSpacing = 0.02f
      maxLines = 1
      ellipsize = TextUtils.TruncateAt.END
    }
    header.addView(headerTitle, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
    countdown = TextView(context).apply {
      setTextColor(Color.WHITE)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f)
      typeface = Typeface.DEFAULT_BOLD
      setPadding(dp(14), dp(5), dp(14), dp(5))
      background = GradientDrawable().apply {
        setColor(Color.parseColor("#33000000"))
        cornerRadius = dp(20).toFloat()
      }
    }
    header.addView(countdown)
    card.addView(header)

    // ---- body ----
    val body = LinearLayout(context).apply {
      orientation = LinearLayout.VERTICAL
      setPadding(dp(22), dp(18), dp(22), dp(22))
    }
    if (alert.isDelivery) buildDeliveryBody(body) else buildRestaurantBody(body)
    card.addView(body)

    addView(card, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT))
    setMuted(muted)
  }

  private fun text(sizeSp: Float, color: String, bold: Boolean = false, lines: Int = 2): TextView =
    TextView(context).apply {
      setTextSize(TypedValue.COMPLEX_UNIT_SP, sizeSp)
      setTextColor(Color.parseColor(color))
      if (bold) typeface = Typeface.DEFAULT_BOLD
      maxLines = lines
      ellipsize = TextUtils.TruncateAt.END
    }

  private fun amountText(): TextView = text(40f, "#111827", bold = true, lines = 1).apply {
    text = if (alert.amount.isNotEmpty()) "₹${alert.amount}" else "₹—"
  }

  private fun buildRestaurantBody(body: LinearLayout) {
    body.addView(amountText())
    val meta = OrderAlertService.summaryOf(alert)
    if (meta.isNotEmpty()) {
      body.addView(text(16f, "#6B7280", bold = true, lines = 1).apply { text = meta }, marginTop(4))
    }
    if (alert.itemsSummary.isNotEmpty()) {
      body.addView(text(18f, "#111827", bold = true, lines = 2).apply { text = alert.itemsSummary }, marginTop(12))
    }
    val row = buttonRow()
    val mute = outlinedButton("Mute") { onAction("mute") }
    muteButton = mute
    row.addView(mute, weight(1f))
    row.addView(outlinedButton("View") { onAction("view") }, weight(1f, marginStart = dp(10)))
    row.addView(filledButton("Accept") { onAction("accept") }, weight(1.5f, marginStart = dp(10)))
    body.addView(row, marginTop(18))
  }

  private fun buildDeliveryBody(body: LinearLayout) {
    val top = LinearLayout(context).apply { orientation = LinearLayout.HORIZONTAL }
    val left = LinearLayout(context).apply { orientation = LinearLayout.VERTICAL }
    left.addView(amountText())
    left.addView(text(15f, "#6B7280", bold = true, lines = 1).apply { text = "Your earning" })
    top.addView(left, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
    val right = LinearLayout(context).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.END
    }
    if (alert.dropKm.isNotEmpty()) {
      right.addView(text(16f, "#6B7280", bold = true, lines = 1).apply { text = "${alert.dropKm} km drop" })
    }
    if (alert.collectCash) {
      right.addView(
        text(15f, "#B45309", bold = true, lines = 1).apply {
          text = "Collect cash"
          setPadding(dp(12), dp(4), dp(12), dp(4))
          background = GradientDrawable().apply {
            setColor(Color.parseColor("#FEF3C7"))
            cornerRadius = dp(14).toFloat()
          }
        },
        LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply { topMargin = dp(6) },
      )
    }
    top.addView(right)
    body.addView(top)

    body.addView(stop("#10A37F", "PICKUP", listOf(alert.pickupName, alert.pickupAddress).filter { it.isNotEmpty() }.joinToString(", ")), marginTop(14))
    body.addView(stop("#EF4444", "DROP", alert.dropAddress), marginTop(10))

    val row = buttonRow()
    row.addView(outlinedButton("Reject") { onAction("reject") }, weight(1f))
    row.addView(filledButton("Accept") { onAction("accept") }, weight(1.4f, marginStart = dp(12)))
    body.addView(row, marginTop(18))
  }

  private fun stop(dotColor: String, label: String, value: String): View {
    val row = LinearLayout(context).apply { orientation = LinearLayout.HORIZONTAL }
    val dot = View(context).apply {
      background = GradientDrawable().apply {
        shape = GradientDrawable.OVAL
        setColor(Color.parseColor(dotColor))
      }
    }
    row.addView(dot, LinearLayout.LayoutParams(dp(14), dp(14)).apply { topMargin = dp(3); marginEnd = dp(12) })
    val col = LinearLayout(context).apply { orientation = LinearLayout.VERTICAL }
    col.addView(text(13f, "#6B7280", bold = true, lines = 1).apply { text = label; letterSpacing = 0.04f })
    col.addView(text(18f, "#111827", bold = true, lines = 2).apply { text = value.ifEmpty { "—" } })
    row.addView(col, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
    return row
  }

  private fun buttonRow() = LinearLayout(context).apply {
    orientation = LinearLayout.HORIZONTAL
    gravity = Gravity.CENTER_VERTICAL
  }

  private fun outlinedButton(label: String, onClick: () -> Unit): TextView =
    text(18f, "#374151", bold = true, lines = 1).apply {
      text = label
      gravity = Gravity.CENTER
      minHeight = dp(56)
      background = GradientDrawable().apply {
        setColor(Color.WHITE)
        setStroke(dp(1), Color.parseColor("#D1D5DB"))
        cornerRadius = dp(18).toFloat()
      }
      isClickable = true
      setOnClickListener { onClick() }
    }

  private fun filledButton(label: String, onClick: () -> Unit): TextView =
    text(19f, "#FFFFFF", bold = true, lines = 1).apply {
      text = label
      gravity = Gravity.CENTER
      minHeight = dp(56)
      background = GradientDrawable().apply {
        setColor(Color.parseColor("#0E8F63"))
        cornerRadius = dp(18).toFloat()
      }
      isClickable = true
      setOnClickListener { onClick() }
    }

  private fun weight(w: Float, marginStart: Int = 0) =
    LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, w).apply { this.marginStart = marginStart }

  private fun marginTop(top: Int) =
    LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply { topMargin = dp(top) }

  fun updateCountdown(seconds: Int, count: Int) {
    countdown.text = "${seconds}s"
    headerTitle.text = if (count > 1) "${alert.header}  (+${count - 1})" else alert.header
  }

  fun setMuted(muted: Boolean) {
    muteButton?.text = if (muted) "Unmute" else "Mute"
  }
}
