import { useState } from "react"
import { Pencil, Plus, Trash2 } from "lucide-react"
import { useAction, useFilters, useForm, useQuery } from "../../Grocery/shared/hooks"
import { formatDateTime, money } from "../../Grocery/shared/format"
import { Button, Card, ConfirmButton, Empty, Field, FormModal, ListCard, Loaded, NumberInput, Page, Pill, Select, Table, Tabs, TextInput, Toggle } from "../../Grocery/shared/ui"
import { SELLER_EVENT, refresh, sellerApi } from "../api"

export const PERMISSIONS = [
  ["orders", "Online orders", "Accept, pack and return orders, open or close the shop"],
  ["products", "Products", "Add and change products and prices"],
  ["stock", "Stock", "Change stock, purchases and stock counts"],
  ["pos", "Counter billing", "Make bills at the shop counter"],
  ["parties", "Customers and suppliers", "Credit customers, suppliers and their payments"],
  ["reports", "Reports", "Sales, GST and stock reports"],
  ["finance", "Earnings", "See earnings and withdrawals (only you can withdraw)"],
  ["campaigns", "Campaigns", "Join SwaadExpress campaigns"],
]
const PERMISSION_NAME = Object.fromEntries(PERMISSIONS.map(([key, name]) => [key, name]))
const BLANK = { name: "", phone: "", roleName: "Staff", permissions: ["orders", "pos"], isActive: true, password: "" }

function StaffForm({ person, onClose }) {
  const form = useForm(() => (person ? { ...BLANK, ...person, password: "" } : BLANK))
  const { values: v, set, bind } = form
  const { busy, run } = useAction()
  const flip = (key) => set("permissions", v.permissions.includes(key) ? v.permissions.filter((p) => p !== key) : [...v.permissions, key])
  const save = async () => {
    const { name, phone, roleName, permissions, isActive, password } = v
    const body = { name, phone, roleName, permissions, isActive, ...(password ? { password } : {}) }
    const done = person ? "Saved" : `${name} can now log in with ${phone}`
    if (await run(() => (person ? sellerApi.patch(`/staff/${person._id}`, body) : sellerApi.post("/staff", body)), { done })) {
      refresh()
      onClose()
    }
  }
  return (
    <FormModal open wide onClose={onClose} title={person ? `Change ${person.name}` : "Add a staff member"} subtitle="They log in to this panel with their own phone number and password." onSave={save} busy={busy}>
      <div className="grid sm:grid-cols-2 gap-3">
        <Field label="Name" required><TextInput required maxLength={80} {...bind("name")} /></Field>
        <Field label="Phone number" required><TextInput required inputMode="numeric" pattern="[6-9][0-9]{9}" maxLength={10} title="10-digit mobile number" {...bind("phone")} /></Field>
        <Field label="Job" hint="For example Cashier or Packer"><TextInput maxLength={40} {...bind("roleName")} /></Field>
        <Field label={person ? "New password" : "Password"} required={!person} hint={person ? "Leave empty to keep the current one. A new password logs them out." : "At least 6 characters"}>
          <TextInput type="password" autoComplete="new-password" minLength={6} maxLength={72} required={!person} {...bind("password")} />
        </Field>
      </div>
      <fieldset>
        <legend className="mb-2 text-sm font-medium text-slate-700">What they can do</legend>
        <div className="grid sm:grid-cols-2 gap-2">
          {PERMISSIONS.map(([key, name, hint]) => (
            <label key={key} className="flex cursor-pointer gap-2 rounded-lg border border-border p-2.5 hover:border-gold-300">
              <input type="checkbox" name="permission" className="mt-0.5 h-4 w-4 accent-gold-600" checked={v.permissions.includes(key)} onChange={() => flip(key)} />
              <span><span className="block text-sm font-semibold text-slate-900">{name}</span><span className="text-xs text-slate-500">{hint}</span></span>
            </label>
          ))}
        </div>
      </fieldset>
      {person && <Toggle checked={v.isActive} onChange={(on) => set("isActive", on)} label="Can log in" hint="Turn off to stop this person using the panel" />}
    </FormModal>
  )
}

function People() {
  const query = useQuery(() => sellerApi.get("/staff"), [], { event: SELLER_EVENT })
  const [editing, setEditing] = useState(null)
  return (
    <>
      <Card title="Staff" actions={<Button size="sm" onClick={() => setEditing("new")}><Plus />Add staff</Button>} flush>
        <Loaded query={query}>
          {(people) => (
            <Table
              rows={people} onRow={setEditing} empty={<Empty title="No staff yet">Add the people who work at your shop so they can take orders and make bills.</Empty>}
              columns={[
                { title: "Name", cell: (s) => <><b className="text-slate-900">{s.name}</b><span className="block text-xs text-slate-500">{s.phone} · {s.roleName}</span></> },
                { title: "Can do", cell: (s) => <span className="text-xs">{s.permissions.map((p) => PERMISSION_NAME[p]).join(", ") || "Nothing yet"}</span> },
                { title: "Last login", cell: (s) => formatDateTime(s.lastLoginAt) },
                { title: "", cell: (s) => (s.isActive ? <Pill label="Active" tone="green" /> : <Pill label="Turned off" tone="gray" />) },
                {
                  title: "", right: true, cell: (s) => (
                    <div className="flex justify-end gap-1">
                      <Button size="icon" variant="ghost" aria-label={`Change ${s.name}`} onClick={(e) => { e.stopPropagation(); setEditing(s) }}><Pencil /></Button>
                      <ConfirmButton
                        size="icon" variant="ghost" danger aria-label={`Remove ${s.name}`} title={`Remove ${s.name}?`} confirmLabel="Remove"
                        body="They are logged out and cannot log in again. Bills they made stay." done="Removed"
                        onConfirm={async () => { await sellerApi.del(`/staff/${s._id}`); refresh() }}
                      ><Trash2 /></ConfirmButton>
                    </div>
                  ),
                },
              ]}
            />
          )}
        </Loaded>
      </Card>
      {editing && <StaffForm person={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    </>
  )
}

function Handover({ person, onClose }) {
  const [amount, setAmount] = useState(String(person.withStaff))
  const [note, setNote] = useState("")
  const { busy, run } = useAction()
  const save = async () => {
    if (await run(() => sellerApi.post("/staff/cash", { staffId: person._id, amount: Number(amount), note }), { done: "Handover saved" })) {
      refresh()
      onClose()
    }
  }
  return (
    <FormModal open onClose={onClose} title={`Cash from ${person.name}`} subtitle={`${person.name} is holding ${money(person.withStaff)} from counter sales.`} onSave={save} saveLabel="Save handover" busy={busy}>
      <Field label="Amount handed to you" required><NumberInput prefix="₹" required min="0.01" max={person.withStaff} step="0.01" value={amount} onChange={setAmount} autoFocus /></Field>
      <Field label="Note"><TextInput maxLength={200} value={note} onChange={setNote} placeholder="Optional" /></Field>
    </FormModal>
  )
}

function Cash() {
  const query = useQuery(() => sellerApi.get("/staff/cash"), [], { event: SELLER_EVENT })
  const [taking, setTaking] = useState(null)
  return (
    <>
      <Card title="Cash with staff" flush>
        <p className="px-4 pb-2 text-sm text-slate-500">Cash each person took at the counter, less what they gave you.</p>
        <Loaded query={query}>
          {(rows) => (
            <Table
              rows={rows} empty={<Empty title="No staff yet" />}
              columns={[
                { title: "Name", cell: (s) => <b className="text-slate-900">{s.name}</b> },
                { title: "Cash taken", right: true, cell: (s) => money(s.collected) },
                { title: "Given to you", right: true, cell: (s) => money(s.handedOver) },
                { title: "Still holding", right: true, cell: (s) => <b className={s.withStaff > 0 ? "text-gold-700" : ""}>{money(s.withStaff)}</b> },
                { title: "", right: true, cell: (s) => <Button size="sm" variant="outline" disabled={s.withStaff <= 0} onClick={() => setTaking(s)}>Record handover</Button> },
              ]}
            />
          )}
        </Loaded>
      </Card>
      {taking && <Handover person={taking} onClose={() => setTaking(null)} />}
    </>
  )
}

/** Says in words what a request in the activity log did. */
const ACTIONS = [
  [/^POST \/orders\/[^/]+\/accept/, "Accepted an order"],
  [/^POST \/orders\/[^/]+\/packed/, "Marked an order packed"],
  [/^POST \/orders\/[^/]+\/cancel/, "Turned down an order"],
  [/^POST \/orders\/[^/]+\/return/, "Answered a return"],
  [/^POST \/orders\/[^/]+\/arrived/, "Said the rider arrived"],
  [/^PATCH \/me\/availability/, "Opened or closed the shop"],
  [/^POST \/products$/, "Added a product"],
  [/^(PUT|PATCH) \/products\/[^/]+\/stock/, "Changed stock"],
  [/^(PUT|PATCH) \/products/, "Changed a product"],
  [/^DELETE \/products/, "Deleted a product"],
  [/^POST \/pos\/bills\/[^/]+\/cancel/, "Cancelled a counter bill"],
  [/^POST \/pos\/bills/, "Made a counter bill"],
  [/^POST \/pos\/purchases\/[^/]+\/cancel/, "Cancelled a purchase"],
  [/^(POST|PUT) \/pos\/purchases/, "Saved a purchase"],
  [/^POST \/pos\/stock-count/, "Saved a stock count"],
  [/^(POST|PATCH|DELETE) \/pos\/parties/, "Changed a customer or supplier"],
  [/^PATCH \/pos\/settings/, "Changed counter settings"],
  [/^PUT \/campaigns/, "Answered a campaign"],
]
const describe = (a) => {
  const line = `${a.method} ${a.path.replace(/^.*\/grocery\/seller/, "").split("?")[0]}`
  return ACTIONS.find(([pattern]) => pattern.test(line))?.[1] || line
}

function Activity() {
  const [f, setFilters] = useFilters()
  const people = useQuery(() => sellerApi.get("/staff"), [])
  const query = useQuery(() => sellerApi.get("/staff/activity", { page: f.page, staffId: f.staffId }), [f.page, f.staffId], { event: SELLER_EVENT })
  return (
    <ListCard
      query={query} onPage={(page) => setFilters({ page })} empty={<Empty title="Nothing done by staff yet" />}
      filters={<Field label="Person"><Select className="w-52" value={f.staffId} onChange={(staffId) => setFilters({ staffId })} options={[["", "Everyone"], ...(people.data || []).map((s) => [s._id, s.name])]} /></Field>}
      columns={[
        { title: "When", cell: (a) => formatDateTime(a.createdAt) },
        { title: "Who", cell: (a) => a.staffName || "-" },
        { title: "What", cell: (a) => describe(a) },
      ]}
    />
  )
}

export default function Staff() {
  const [f, setFilters] = useFilters({ view: "people" })
  return (
    <Page title="Staff" subtitle="Give the people who work for you their own login, with only what they need.">
      <Tabs value={f.view} onChange={(view) => setFilters({ view, staffId: null })} tabs={[["people", "People"], ["cash", "Cash"], ["activity", "Activity"]]} />
      {f.view === "cash" ? <Cash /> : f.view === "activity" ? <Activity /> : <People />}
    </Page>
  )
}
