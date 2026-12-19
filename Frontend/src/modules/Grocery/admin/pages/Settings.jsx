import { adminApi } from "../../shared/api"
import { useAction, useForm, useQuery } from "../../shared/hooks"
import { Button, Card, Field, Loaded, NumberInput, Page, Select, TextInput, Toggle } from "../../shared/ui"

/** Lists are edited as text with commas. */
const forForm = (s) => ({ ...s, dispatchRadiusKm: s.dispatchRadiusKm.join(", "), searchHints: (s.searchHints || []).join(", ") })

function Form({ settings }) {
  const { busy, run } = useAction()
  const { values: v, bind, set, reset, dirty } = useForm(() => forForm(settings))
  const toggle = (field) => ({ checked: v[field], onChange: (on) => set(field, on) })
  const save = async (event) => {
    event.preventDefault()
    const saved = await run(() => {
      const radius = v.dispatchRadiusKm.split(",").map((n) => n.trim()).filter(Boolean).map(Number)
      if (!radius.length || radius.some((n) => !(n >= 0.5 && n <= 50))) throw new Error("Search distances: write numbers from 0.5 to 50 with commas, like 2, 4, 6")
      if (!v.codEnabled && !v.onlineEnabled && !v.walletEnabled) throw new Error("Keep at least one way to pay")
      return adminApi.patch("/settings", { ...v, dispatchRadiusKm: [...radius].sort((a, b) => a - b), searchHints: v.searchHints.split(",").map((w) => w.trim()).filter(Boolean) })
    }, { done: "Settings saved" })
    if (saved) reset(forForm(saved))
  }
  const rupee = (field, label, hint) => <Field label={label} hint={hint}><NumberInput required prefix="₹" {...bind(field)} /></Field>
  const whole = (field, label, suffix, min, max, hint) => <Field label={label} hint={hint}><NumberInput required step="1" min={min} max={max} suffix={suffix} {...bind(field)} /></Field>
  const grid = "grid sm:grid-cols-2 gap-4"
  return (
    <form onSubmit={save} className="space-y-4">
      <Card title="Grocery service">
        <Toggle label="Grocery is open to customers" hint="Off hides grocery from customers and stops new orders. Running orders carry on." {...toggle("isEnabled")} />
        <Field label="Delivery time shown to customers" className="mt-3 max-w-xs"><TextInput required maxLength={40} {...bind("etaLabel")} /></Field>
        <Field label="Words in the search box" hint="With commas, up to 12. They take turns. Empty uses your category names." className="mt-3"><TextInput placeholder="Atta, Milk, Chocolate" {...bind("searchHints")} /></Field>
      </Card>
      <div className="grid lg:grid-cols-2 gap-4 items-start">
        <Card title="Payment">
          <div className="divide-y divide-border mb-4">
            <Toggle label="Cash on delivery" {...toggle("codEnabled")} />
            <Toggle label="Online payment" {...toggle("onlineEnabled")} />
            <Toggle label="SwaadExpress wallet" {...toggle("walletEnabled")} />
          </div>
          <div className={grid}>
            {rupee("minOrderValue", "Smallest order", "0 means no minimum")}
            {rupee("maxCodOrder", "Largest cash order", "0 means no limit")}
            {whole("paymentMinutes", "Time to finish an online payment", "min", 5, 60)}
          </div>
        </Card>
        <Card title="What customers pay for delivery">
          <div className={grid}>
            <Field label="Delivery fee" className="sm:col-span-2" hint="Charged once for every shop in the cart"><Select {...bind("deliveryMode")} options={[["distance", "By distance"], ["fixed", "Same for everyone"]]} /></Field>
            {v.deliveryMode === "fixed" ? rupee("fixedDeliveryFee", "Delivery fee amount") : (
              <>
                {rupee("baseDeliveryFee", "First distance costs")}
                <Field label="First distance"><NumberInput required suffix="km" {...bind("baseDistanceKm")} /></Field>
                {rupee("perKmFee", "Each km after that")}
              </>
            )}
            {rupee("freeDeliveryAbove", "Free delivery from", "0 means never free")}
            {rupee("platformFee", "Platform fee")}
            <Field label="Handling fee" hint="The amounts are set on each main tab in Categories"><Select {...bind("handlingFeeStrategy")} options={[["highest", "The highest one in the cart"], ["sum", "Add them all up"], ["none", "Do not charge"]]} /></Field>
          </div>
        </Card>
        <Card title="What riders earn">
          <div className={grid}>
            {rupee("riderBasePay", "First distance pays")}
            <Field label="First distance"><NumberInput required suffix="km" {...bind("riderBaseKm")} /></Field>
            {rupee("riderPerKm", "Each km after that")}
            {rupee("returnPickupPay", "Collecting a return")}
          </div>
        </Card>
        <Card title="Order timers">
          <div className={grid}>
            {whole("sellerAcceptSeconds", "Shop has to accept within", "sec", 30, 1800, "After this the order is cancelled and refunded")}
            {whole("riderOfferSeconds", "Riders see an offer for", "sec", 15, 600)}
            <Field label="Search distances for riders" hint="In km. Each round looks further: 5, 10, 15" className="sm:col-span-2"><TextInput required {...bind("dispatchRadiusKm")} /></Field>
          </div>
        </Card>
        <Card title="Returns">
          <Toggle label="Customers can return items" {...toggle("returnsEnabled")} />
          <div className="mt-3 max-w-xs">{whole("returnWindowHours", "Return period after delivery", "hours", 0, 720, "Shops are paid only after this time")}</div>
        </Card>
        <Card title="Sellers">
          <div className="divide-y divide-border mb-4">
            <Toggle label="Approve new products" hint="New products wait for an admin" {...toggle("newProductNeedsApproval")} />
            <Toggle label="Approve changed products" hint="Edits to an approved product wait too, and it is hidden meanwhile" {...toggle("editedProductNeedsApproval")} />
          </div>
          <div className="max-w-xs"><Field label="Smallest payout request"><NumberInput required min="1" prefix="₹" {...bind("minSellerWithdrawal")} /></Field></div>
        </Card>
      </div>
      <div className="sticky bottom-0 flex items-center justify-end gap-3 rounded-xl border border-border bg-white px-4 py-3 shadow-lg">
        {dirty && <span className="text-sm text-slate-500">Changes not saved</span>}
        <Button type="submit" busy={busy} disabled={!dirty}>Save settings</Button>
      </div>
    </form>
  )
}

export default function Settings() {
  const query = useQuery(() => adminApi.get("/settings"))
  return (
    <Page title="Grocery Settings" subtitle="Fees, rider pay, timers and rules for grocery only. Food settings are not changed.">
      <Loaded query={query}>{(settings) => <Form settings={settings} />}</Loaded>
    </Page>
  )
}
