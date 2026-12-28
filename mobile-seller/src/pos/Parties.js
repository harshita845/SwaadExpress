// Grocery/pos/Parties.jsx
import { router, useLocalSearchParams } from "expo-router";
import { Pencil, Phone, Plus } from "lucide-react-native";
import { useState } from "react";
import { Linking, Pressable, View } from "react-native";
import { formatDateTime, money } from "../lib/format";
import { useAction, useFilters, useQuery } from "../lib/hooks";
import { Button, Card, ConfirmButton, Empty, Facts, Field, FormModal, goBack, ListCard, Loaded, NumberInput, Page, Pager, SearchBox, Stat, Table, Text, TextInput } from "../ui";
import { Select } from "../ui/inputs";
import { amber, gold, green, slate } from "../ui/theme";
import { MODES, modeOptions, usePos } from "./context";
import { PartyForm } from "./pickers";

const WORDS = {
  customer: { title: "Customers", one: "customer", subtitle: "Regular customers, and what they owe the shop", due: "Owes the shop", pay: "Money received", path: "customers", reference: "bills" },
  supplier: { title: "Suppliers", one: "supplier", subtitle: "Who the shop buys from, and what it owes them", due: "The shop owes", pay: "Money paid", path: "suppliers", reference: "purchases" },
};
const ENTRY = { bill: "Bill on credit", payment: "Payment", purchase: "Purchase on credit", adjustment: "Correction", reversal: "Taken off" };

export function Parties({ kind }) {
  const { api, base } = usePos();
  const words = WORDS[kind];
  const [adding, setAdding] = useState(false);
  const [f, setFilters] = useFilters();
  const query = useQuery(() => api.get("/parties", { kind, q: f.q, due: f.due, page: f.page }), [JSON.stringify(f)]);
  const open = (party) => router.push(`${base}/${words.path}/${party._id}`);
  return (
    <Page title={words.title} subtitle={words.subtitle} actions={<Button icon={Plus} onPress={() => setAdding(true)}>{`Add ${words.one}`}</Button>}>
      <ListCard
        query={query} onPage={(page) => setFilters({ page })} onRow={open} empty={<Empty title={`No ${words.title.toLowerCase()} found`} />}
        filters={(
          <>
            <SearchBox value={f.q} onChange={(q) => setFilters({ q })} placeholder="Name or phone" />
            <Field label="Show" style={{ width: 160 }}><Select accessibilityLabel="Show" value={f.due} onChange={(due) => setFilters({ due })} options={[["", "Everyone"], ["true", "With a balance"]]} /></Field>
          </>
        )}
        columns={[
          { title: "Name", w: 110, cell: (p) => <Text size={14} weight={600}>{p.name}</Text> },
          { title: "Phone", w: 124, cell: (p) => p.phone || "-" },
          { title: words.due, right: true, cell: (p) => <Text size={14} weight={700} color={p.balance > 0 ? amber[800] : slate[700]}>{money(p.balance)}</Text> },
          ...(kind === "customer" ? [{ title: "Credit limit", right: true, cell: (p) => (p.creditLimit ? money(p.creditLimit) : "None") }] : []),
        ]}
      />
      {adding ? <PartyForm kind={kind} onClose={() => setAdding(false)} onSaved={(party) => { setAdding(false); open(party); }} /> : null}
    </Page>
  );
}

function MoneyModal({ party, words, onClose, onSaved }) {
  const { api } = usePos();
  const [amount, setAmount] = useState(party.balance > 0 ? String(party.balance) : "");
  const [mode, setMode] = useState("cash");
  const [note, setNote] = useState("");
  const { busy, run } = useAction();
  const save = async () => {
    if (await run(() => api.post(`/parties/${party._id}/payments`, { amount: Number(amount), mode, note }), { done: "Payment saved" })) onSaved();
  };
  return (
    <FormModal open onClose={onClose} title={words.pay} subtitle={party.name} onSave={save} busy={busy}>
      <Field label="Amount" required><NumberInput prefix="₹" required min="0.01" autoFocus value={amount} onChange={setAmount} /></Field>
      <Field label="Paid with"><Select accessibilityLabel="Paid with" value={mode} onChange={setMode} options={modeOptions} /></Field>
      <Field label="Note"><TextInput maxLength={200} value={note} onChange={setNote} /></Field>
    </FormModal>
  );
}

function CorrectModal({ party, words, onClose, onSaved }) {
  const { api } = usePos();
  const [v, setV] = useState({ way: "add", amount: "", note: "" });
  const set = (field) => (value) => setV((now) => ({ ...now, [field]: value }));
  const { busy, run } = useAction();
  const save = async () => {
    if (await run(() => api.post(`/parties/${party._id}/adjustments`, { amount: Number(v.amount) * (v.way === "add" ? 1 : -1), note: v.note }), { done: "Balance corrected" })) onSaved();
  };
  return (
    <FormModal open onClose={onClose} title="Correct the balance" subtitle={`${words.due} ${money(party.balance)} now`} onSave={save} busy={busy}>
      <Field label="Change"><Select accessibilityLabel="Change" value={v.way} onChange={set("way")} options={[["add", "Add to what is due"], ["take", "Take off what is due"]]} /></Field>
      <Field label="Amount" required><NumberInput prefix="₹" required min="0.01" value={v.amount} onChange={set("amount")} /></Field>
      <Field label="Reason" required><TextInput required maxLength={200} placeholder="For example: balance from the old book" value={v.note} onChange={set("note")} /></Field>
    </FormModal>
  );
}

export function PartyDetail({ kind }) {
  const { id } = useLocalSearchParams();
  const { api, base, can } = usePos();
  const words = WORDS[kind];
  const list = `${base}/${words.path}`;
  const [open, setOpen] = useState("");
  const [page, setPage] = useState(1);
  const query = useQuery(() => api.get(`/parties/${id}/ledger`, { page }), [id, page]);
  const party = query.data?.party;
  const done = () => {
    setOpen("");
    query.reload();
  };
  const linkOf = (entry) => (entry.referenceId && (kind === "supplier" ? can("stock") : can("pos") || can("reports")) ? `${base}/${words.reference}/${entry.referenceId}` : "");
  return (
    <Page
      back={list} title={party?.name || ""} subtitle={party ? `${words.one === "customer" ? "Customer" : "Supplier"}${party.isDeleted ? ", deleted" : ""}` : ""}
      actions={party && !party.isDeleted ? (
        <>
          <Button onPress={() => setOpen("pay")}>{words.pay}</Button>
          {can("parties") ? (
            <>
              <Button variant="outline" onPress={() => setOpen("correct")}>Correct balance</Button>
              <Button variant="outline" icon={Pencil} onPress={() => setOpen("edit")}>Edit</Button>
              <ConfirmButton variant="outline" danger title={`Delete ${party.name}?`} body="Old bills keep the name." done="Deleted" onConfirm={async () => { await api.del(`/parties/${id}`); goBack(list); }}>Delete</ConfirmButton>
            </>
          ) : null}
        </>
      ) : null}
    >
      <Loaded query={query}>
        {({ party: p, ...ledger }) => (
          <>
            <Stat label={p.balance < 0 ? "Paid in advance" : words.due} value={money(Math.abs(p.balance))} />
            <Card title="Details">
              <Facts rows={[
                ["Phone", p.phone && (
                  <Pressable key="p" onPress={() => Linking.openURL(`tel:${p.phone}`).catch(() => {})} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                    <Phone size={14} color={gold[700]} /><Text size={14} color={gold[700]}>{p.phone}</Text>
                  </Pressable>
                )],
                ["Email", p.email], ["Address", p.address], ["GSTIN", p.gstin], kind === "customer" && ["Credit limit", p.creditLimit ? money(p.creditLimit) : "None"],
              ]} />
            </Card>
            <Card title="Account" flush>
              <Table
                rows={ledger.items} empty={<Empty title="No entries yet" />}
                columns={[
                  { title: "Date", w: 120, cell: (e) => formatDateTime(e.createdAt) },
                  { title: "Entry", w: 130, cell: (e) => (
                    <View>
                      {linkOf(e) ? <Text size={14} weight={500} color={gold[700]} onPress={() => router.push(linkOf(e))}>{ENTRY[e.type]}</Text> : <Text size={14} color={slate[700]}>{ENTRY[e.type]}</Text>}
                      <Text size={12} color={slate[500]}>{[MODES[e.mode], e.note].filter(Boolean).join(" · ")}</Text>
                    </View>
                  ) },
                  { title: "Amount", right: true, cell: (e) => <Text size={14} color={e.amount < 0 ? green[700] : slate[700]}>{e.amount > 0 ? "+" : ""}{money(e.amount)}</Text> },
                  { title: "Balance", right: true, cell: (e) => money(e.balanceAfter) },
                  { title: "By", cell: (e) => e.byName },
                ]}
              />
              <Pager data={ledger} onPage={setPage} />
            </Card>
          </>
        )}
      </Loaded>
      {open === "pay" ? <MoneyModal party={party} words={words} onClose={() => setOpen("")} onSaved={done} /> : null}
      {open === "correct" ? <CorrectModal party={party} words={words} onClose={() => setOpen("")} onSaved={done} /> : null}
      {open === "edit" ? <PartyForm kind={kind} party={party} onClose={() => setOpen("")} onSaved={done} /> : null}
    </Page>
  );
}
