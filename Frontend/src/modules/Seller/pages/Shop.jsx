import { useState } from "react"
import { toast } from "sonner"
import { ShopFields, shopValues } from "../../Grocery/shared/ShopForm"
import { useAction, useForm } from "../../Grocery/shared/hooks"
import { formatDate, toLocalInput, fromLocalInput } from "../../Grocery/shared/format"
import { Button, Card, Field, FormModal, Page, Pill, TextInput, Toggle } from "../../Grocery/shared/ui"
import { sellerApi } from "../api"
import { useSession } from "../session"

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]

const hoursValues = (s) => ({
  useHours: Boolean(s.useHours),
  hours: { open: s.hours?.open || "09:00", close: s.hours?.close || "22:00", days: s.hours?.days || [0, 1, 2, 3, 4, 5, 6] },
  holiday: { from: toLocalInput(s.holiday?.from), to: toLocalInput(s.holiday?.to), message: s.holiday?.message || "" },
})

function Details() {
  const { seller, setSeller } = useSession()
  const form = useForm(() => shopValues(seller))
  const { busy, run } = useAction()
  const rejected = seller.status === "rejected"
  const save = async (event) => {
    event.preventDefault()
    if (!Number.isFinite(Number(form.values.location?.lat))) { toast.error("Mark the shop on the map"); return }
    const updated = await run(() => sellerApi.patch("/me", form.values), { done: rejected ? "Saved and sent for approval again" : "Shop details saved" })
    if (updated) {
      setSeller(updated)
      form.reset(shopValues(updated))
    }
  }
  return (
    <form onSubmit={save} className="space-y-4">
      <ShopFields form={form} />
      <div className="sticky bottom-[calc(var(--seller-tabs,0px)+0.5rem)] z-10 flex justify-end">
        <Button type="submit" size="lg" busy={busy} disabled={!form.dirty} className="shadow-lg">{rejected ? "Save and send again" : "Save details"}</Button>
      </div>
    </form>
  )
}

function Hours() {
  const { seller, setSeller, can } = useSession()
  const form = useForm(() => hoursValues(seller))
  const { values: v, set } = form
  const { busy, run } = useAction()
  const hours = (field, value) => set("hours", { ...v.hours, [field]: value })
  const holiday = (field, value) => set("holiday", { ...v.holiday, [field]: value })
  const flipDay = (day) => hours("days", v.hours.days.includes(day) ? v.hours.days.filter((d) => d !== day) : [...v.hours.days, day].sort())
  const save = async (event) => {
    event.preventDefault()
    if (v.useHours && !v.hours.days.length) { toast.error("Choose at least one day"); return }
    if (v.holiday.from && v.holiday.to && v.holiday.to <= v.holiday.from) { toast.error("The holiday must end after it starts"); return }
    const body = { useHours: v.useHours, hours: v.hours, holiday: { from: fromLocalInput(v.holiday.from) || null, to: fromLocalInput(v.holiday.to) || null, message: v.holiday.message } }
    const updated = await run(() => sellerApi.patch("/me/availability", body), { done: "Opening hours saved" })
    if (updated) {
      setSeller(updated)
      form.reset(hoursValues(updated))
    }
  }
  const disabled = !can("orders")
  const onHoliday = seller.holiday?.to && new Date(seller.holiday.to) > new Date()
  return (
    <Card title="Opening hours" actions={onHoliday && <Pill label={`Holiday till ${formatDate(seller.holiday.to)}`} tone="amber" />}>
      <form onSubmit={save} className="space-y-4">
        <fieldset disabled={disabled} className="space-y-4">
          <Toggle checked={v.useHours} onChange={(on) => set("useHours", on)} label="Open and close by the clock" hint="Customers can order only in these hours. The Open switch at the top still works on top of this." />
          {v.useHours && (
            <div className="space-y-3 rounded-lg bg-slate-50 p-3">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Opens at"><TextInput type="time" required value={v.hours.open} onChange={(value) => hours("open", value)} /></Field>
                <Field label="Closes at" hint={v.hours.close <= v.hours.open ? "Closes after midnight" : ""}><TextInput type="time" required value={v.hours.close} onChange={(value) => hours("close", value)} /></Field>
              </div>
              <div role="group" aria-label="Open on" className="flex flex-wrap gap-1.5">
                {DAYS.map((name, day) => (
                  <button
                    key={name} type="button" aria-pressed={v.hours.days.includes(day)} onClick={() => flipDay(day)}
                    className={`rounded-full border px-3 py-1 text-sm font-semibold ${v.hours.days.includes(day) ? "border-gold-500 bg-gold-100 text-gold-900" : "border-border bg-white text-slate-500"}`}
                  >{name}</button>
                ))}
              </div>
            </div>
          )}
          <div className="space-y-3">
            <p className="text-sm font-medium text-slate-700">Holiday <span className="font-normal text-slate-500">(the shop is closed between these times)</span></p>
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="From"><TextInput type="datetime-local" value={v.holiday.from} onChange={(value) => holiday("from", value)} /></Field>
              <Field label="To"><TextInput type="datetime-local" value={v.holiday.to} min={v.holiday.from} onChange={(value) => holiday("to", value)} /></Field>
            </div>
            <Field label="Message for customers"><TextInput maxLength={200} placeholder="For example: Closed for Diwali" value={v.holiday.message} onChange={(value) => holiday("message", value)} /></Field>
            {(v.holiday.from || v.holiday.to) && <Button size="sm" variant="ghost" onClick={() => set("holiday", { from: "", to: "", message: "" })}>Clear holiday</Button>}
          </div>
        </fieldset>
        {disabled ? <p className="text-sm text-slate-500">Only someone who handles orders can change this.</p> : (
          <div className="flex justify-end"><Button type="submit" busy={busy} disabled={!form.dirty}>Save hours</Button></div>
        )}
      </form>
    </Card>
  )
}

function Password() {
  const { signIn } = useSession()
  const form = useForm({ currentPassword: "", newPassword: "", again: "" })
  const { busy, run } = useAction()
  const save = async (event) => {
    event.preventDefault()
    const { currentPassword, newPassword, again } = form.values
    if (newPassword !== again) { toast.error("The two new passwords are not the same"); return }
    const data = await run(() => sellerApi.post("/auth/change-password", { currentPassword, newPassword }), { done: "Password changed. Other devices are logged out" })
    if (data) {
      signIn(data)
      form.reset({ currentPassword: "", newPassword: "", again: "" })
    }
  }
  return (
    <Card title="Password">
      <form onSubmit={save} className="space-y-3">
        <Field label="Current password" required><TextInput type="password" autoComplete="current-password" required {...form.bind("currentPassword")} /></Field>
        <Field label="New password" required hint="At least 6 characters"><TextInput type="password" autoComplete="new-password" required minLength={6} maxLength={72} {...form.bind("newPassword")} /></Field>
        <Field label="New password again" required><TextInput type="password" autoComplete="new-password" required minLength={6} maxLength={72} {...form.bind("again")} /></Field>
        <div className="flex justify-end"><Button type="submit" variant="outline" busy={busy}>Change password</Button></div>
      </form>
    </Card>
  )
}

function DeleteAccount() {
  const { endSession } = useSession()
  const [open, setOpen] = useState(false)
  const [password, setPassword] = useState("")
  const { busy, run } = useAction()
  const remove = async () => {
    if (await run(() => sellerApi.del("/account", { password }), { done: "Your account is deleted" })) endSession()
  }
  return (
    <Card title="Delete account">
      <p className="text-sm text-slate-600">Your shop, products, staff, counter bills, documents and bank details are removed for good. Past orders stay in SwaadExpress accounts without your name and number. Money you have already earned is sent to your saved bank account or UPI ID.</p>
      <div className="mt-3 flex justify-end">
        <Button variant="outline" className="text-red-700 hover:bg-red-50 hover:text-red-700" onClick={() => { setPassword(""); setOpen(true) }}>Delete account</Button>
      </div>
      <FormModal open={open} onClose={() => setOpen(false)} title="Delete your account?" subtitle="This cannot be undone." onSave={remove} saveLabel="Delete for good" danger busy={busy}>
        <Field label="Your password" required><TextInput type="password" autoComplete="current-password" required maxLength={72} value={password} onChange={setPassword} autoFocus /></Field>
      </FormModal>
    </Card>
  )
}

export default function Shop() {
  const { seller, isOwner, staff } = useSession()
  return (
    <Page title={isOwner ? "My shop" : "My account"} subtitle={isOwner ? "Changes to your details are seen by customers straight away." : `${staff?.name} · ${seller.shopName}`} actions={<Pill status={seller.status} />}>
      {isOwner && <Details />}
      <div className="grid lg:grid-cols-2 gap-4 items-start">
        {seller.status === "approved" && <Hours />}
        <Password />
        {isOwner && <DeleteAccount />}
      </div>
    </Page>
  )
}
