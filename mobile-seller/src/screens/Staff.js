// Seller/pages/Staff.jsx
import { Check, Pencil, Plus, Trash2 } from "lucide-react-native";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { sellerApi } from "../api/seller";
import { refresh, SELLER_EVENT } from "../lib/events";
import { formatDateTime, money } from "../lib/format";
import { useAction, useFilters, useForm, useQuery } from "../lib/hooks";
import { Button, Card, ConfirmButton, Empty, Field, FormModal, ListCard, Loaded, NumberInput, Page, Pill, Table, Tabs, Text, TextInput, Toggle } from "../ui";
import { Select } from "../ui/inputs";
import { colors, gold, slate } from "../ui/theme";

export const PERMISSIONS = [
  ["orders", "Online orders", "Accept, pack and return orders, open or close the shop"],
  ["products", "Products", "Add and change products and prices"],
  ["stock", "Stock", "Change stock, purchases and stock counts"],
  ["pos", "Counter billing", "Make bills at the shop counter"],
  ["parties", "Customers and suppliers", "Credit customers, suppliers and their payments"],
  ["reports", "Reports", "Sales, GST and stock reports"],
  ["finance", "Earnings", "See earnings and withdrawals (only you can withdraw)"],
  ["campaigns", "Campaigns", "Join SwaadExpress campaigns"],
];
const PERMISSION_NAME = Object.fromEntries(PERMISSIONS.map(([key, name]) => [key, name]));
const BLANK = { name: "", phone: "", roleName: "Staff", permissions: ["orders", "pos"], isActive: true, password: "" };

function StaffForm({ person, onClose }) {
  const form = useForm(() => (person ? { ...BLANK, ...person, password: "" } : BLANK));
  const { values: v, set, bind } = form;
  const { busy, run } = useAction();
  const flip = (key) => set("permissions", v.permissions.includes(key) ? v.permissions.filter((p) => p !== key) : [...v.permissions, key]);
  const save = async () => {
    const { name, phone, roleName, permissions, isActive, password } = v;
    const body = { name, phone, roleName, permissions, isActive, ...(password ? { password } : {}) };
    const done = person ? "Saved" : `${name} can now log in with ${phone}`;
    if (await run(() => (person ? sellerApi.patch(`/staff/${person._id}`, body) : sellerApi.post("/staff", body)), { done })) {
      refresh();
      onClose();
    }
  };
  return (
    <FormModal open wide onClose={onClose} title={person ? `Change ${person.name}` : "Add a staff member"} subtitle="They log in to this panel with their own phone number and password." onSave={save} busy={busy}>
      <Field label="Name" required><TextInput required maxLength={80} {...bind("name")} /></Field>
      <Field label="Phone number" required><TextInput required inputMode="numeric" pattern="[6-9][0-9]{9}" maxLength={10} title="10-digit mobile number" {...bind("phone")} /></Field>
      <Field label="Job" hint="For example Cashier or Packer"><TextInput maxLength={40} {...bind("roleName")} /></Field>
      <Field label={person ? "New password" : "Password"} required={!person} hint={person ? "Leave empty to keep the current one. A new password logs them out." : "At least 6 characters"}>
        <TextInput type="password" minLength={6} maxLength={72} required={!person} {...bind("password")} />
      </Field>
      <View accessibilityRole="none" style={{ gap: 8 }}>
        <Text size={14} weight={500} color={slate[700]}>What they can do</Text>
        {PERMISSIONS.map(([key, name, hint]) => {
          const on = v.permissions.includes(key);
          return (
            <Pressable key={key} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => flip(key)} style={{ flexDirection: "row", gap: 8, borderRadius: 10, borderWidth: 1, borderColor: on ? gold[300] : colors.border, padding: 10 }}>
              <View style={{ marginTop: 2, width: 18, height: 18, borderRadius: 4, borderWidth: 1.5, borderColor: on ? gold[600] : slate[300], backgroundColor: on ? gold[600] : "#FFFFFF", alignItems: "center", justifyContent: "center" }}>
                {on ? <Check size={12} color="#FFFFFF" strokeWidth={3} /> : null}
              </View>
              <View style={{ flex: 1 }}>
                <Text size={14} weight={600}>{name}</Text>
                <Text size={12} color={slate[500]} style={{ lineHeight: 24 }}>{hint}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>
      {person ? <Toggle checked={v.isActive} onChange={(on) => set("isActive", on)} label="Can log in" hint="Turn off to stop this person using the panel" /> : null}
    </FormModal>
  );
}

function People() {
  const query = useQuery(() => sellerApi.get("/staff"), [], { event: SELLER_EVENT });
  const [editing, setEditing] = useState(null);
  return (
    <>
      <Card title="Staff" actions={<Button size="sm" icon={Plus} onPress={() => setEditing("new")}>Add staff</Button>} flush>
        <Loaded query={query}>
          {(people) => (
            <Table
              rows={people} onRow={setEditing} empty={<Empty title="No staff yet"><Text size={14} color={slate[500]} align="center">Add the people who work at your shop so they can take orders and make bills.</Text></Empty>}
              columns={[
                { title: "Name", w: 140, cell: (s) => (
                  <View>
                    <Text size={14} weight={700}>{s.name}</Text>
                    <Text size={12} color={slate[500]}>{s.phone} · {s.roleName}</Text>
                  </View>
                ) },
                { title: "Can do", w: 140, cell: (s) => <Text size={12} color={slate[700]}>{s.permissions.map((p) => PERMISSION_NAME[p]).join(", ") || "Nothing yet"}</Text> },
                { title: "Last login", w: 120, cell: (s) => formatDateTime(s.lastLoginAt) },
                { title: "", w: 110, cell: (s) => (s.isActive ? <Pill label="Active" tone="green" /> : <Pill label="Turned off" tone="gray" />) },
                { title: "", right: true, w: 112, cell: (s) => (
                  <View style={{ flexDirection: "row", gap: 4 }}>
                    <Button size="icon" variant="ghost" icon={Pencil} accessibilityLabel={`Change ${s.name}`} onPress={() => setEditing(s)} />
                    <ConfirmButton
                      size="icon" variant="ghost" danger icon={Trash2} accessibilityLabel={`Remove ${s.name}`} title={`Remove ${s.name}?`} confirmLabel="Remove"
                      body="They are logged out and cannot log in again. Bills they made stay." done="Removed"
                      onConfirm={async () => { await sellerApi.del(`/staff/${s._id}`); refresh(); }}
                    />
                  </View>
                ) },
              ]}
            />
          )}
        </Loaded>
      </Card>
      {editing ? <StaffForm person={editing === "new" ? null : editing} onClose={() => setEditing(null)} /> : null}
    </>
  );
}

function Handover({ person, onClose }) {
  const [amount, setAmount] = useState(String(person.withStaff));
  const [note, setNote] = useState("");
  const { busy, run } = useAction();
  const save = async () => {
    if (await run(() => sellerApi.post("/staff/cash", { staffId: person._id, amount: Number(amount), note }), { done: "Handover saved" })) {
      refresh();
      onClose();
    }
  };
  return (
    <FormModal open onClose={onClose} title={`Cash from ${person.name}`} subtitle={`${person.name} is holding ${money(person.withStaff)} from counter sales.`} onSave={save} saveLabel="Save handover" busy={busy}>
      <Field label="Amount handed to you" required><NumberInput prefix="₹" required min="0.01" max={person.withStaff} step="0.01" value={amount} onChange={setAmount} autoFocus /></Field>
      <Field label="Note"><TextInput maxLength={200} value={note} onChange={setNote} placeholder="Optional" /></Field>
    </FormModal>
  );
}

function Cash() {
  const query = useQuery(() => sellerApi.get("/staff/cash"), [], { event: SELLER_EVENT });
  const [taking, setTaking] = useState(null);
  return (
    <>
      <Card title="Cash with staff" flush>
        <Text size={14} color={slate[500]} style={{ paddingHorizontal: 16, paddingBottom: 8 }}>Cash each person took at the counter, less what they gave you.</Text>
        <Loaded query={query}>
          {(rows) => (
            <Table
              rows={rows} empty={<Empty title="No staff yet" />}
              columns={[
                { title: "Name", w: 104, cell: (s) => <Text size={14} weight={700}>{s.name}</Text> },
                { title: "Cash taken", right: true, cell: (s) => money(s.collected) },
                { title: "Given to you", right: true, cell: (s) => money(s.handedOver) },
                { title: "Still holding", right: true, cell: (s) => <Text size={14} weight={700} color={s.withStaff > 0 ? gold[700] : slate[700]}>{money(s.withStaff)}</Text> },
                { title: "", right: true, w: 180, cell: (s) => <Button size="sm" variant="outline" disabled={s.withStaff <= 0} onPress={() => setTaking(s)}>Record handover</Button> },
              ]}
            />
          )}
        </Loaded>
      </Card>
      {taking ? <Handover person={taking} onClose={() => setTaking(null)} /> : null}
    </>
  );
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
];
const describe = (a) => {
  const line = `${a.method} ${a.path.replace(/^.*\/grocery\/seller/, "").split("?")[0]}`;
  return ACTIONS.find(([pattern]) => pattern.test(line))?.[1] || line;
};

function Activity() {
  const [f, setFilters] = useFilters();
  const people = useQuery(() => sellerApi.get("/staff"), []);
  const query = useQuery(() => sellerApi.get("/staff/activity", { page: f.page, staffId: f.staffId }), [f.page, f.staffId], { event: SELLER_EVENT });
  return (
    <ListCard
      query={query} onPage={(page) => setFilters({ page })} empty={<Empty title="Nothing done by staff yet" />}
      filters={<Field label="Person" style={{ width: 208 }}><Select accessibilityLabel="Person" value={f.staffId} onChange={(staffId) => setFilters({ staffId })} options={[["", "Everyone"], ...(people.data || []).map((s) => [s._id, s.name])]} /></Field>}
      columns={[
        { title: "When", w: 120, cell: (a) => formatDateTime(a.createdAt) },
        { title: "Who", cell: (a) => a.staffName || "-" },
        { title: "What", w: 170, cell: (a) => describe(a) },
      ]}
    />
  );
}

export default function Staff() {
  const [f, setFilters] = useFilters({ view: "people" });
  return (
    <Page title="Staff" subtitle="Give the people who work for you their own login, with only what they need.">
      <Tabs value={f.view} onChange={(view) => setFilters({ view, staffId: null })} tabs={[["people", "People"], ["cash", "Cash"], ["activity", "Activity"]]} />
      {f.view === "cash" ? <Cash /> : f.view === "activity" ? <Activity /> : <People />}
    </Page>
  );
}
