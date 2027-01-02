// Seller/pages/Shop.jsx. The web's sticky "Save details" button stays at the bottom of the screen.
import { useState } from "react";
import { Pressable, View } from "react-native";
import { sellerApi } from "../api/seller";
import { shopValues, ShopFields } from "../components/ShopForm";
import { formatDate, fromLocalInput, toLocalInput } from "../lib/format";
import { useAction, useForm } from "../lib/hooks";
import { useSession } from "../session";
import { Button, Card, Field, Form, FormModal, Grid, Page, Pill, Text, TextInput, toast, Toggle } from "../ui";
import { DateInput } from "../ui/inputs";
import { colors, gold, red, shadowLg, slate } from "../ui/theme";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const hoursValues = (s) => ({
  useHours: Boolean(s.useHours),
  hours: { open: s.hours?.open || "09:00", close: s.hours?.close || "22:00", days: s.hours?.days || [0, 1, 2, 3, 4, 5, 6] },
  holiday: { from: toLocalInput(s.holiday?.from), to: toLocalInput(s.holiday?.to), message: s.holiday?.message || "" },
});

function Hours() {
  const { seller, setSeller, can } = useSession();
  const form = useForm(() => hoursValues(seller));
  const { values: v, set } = form;
  const { busy, run } = useAction();
  const hours = (field, value) => set("hours", { ...v.hours, [field]: value });
  const holiday = (field, value) => set("holiday", { ...v.holiday, [field]: value });
  const flipDay = (day) => hours("days", v.hours.days.includes(day) ? v.hours.days.filter((d) => d !== day) : [...v.hours.days, day].sort());
  const save = async () => {
    if (v.useHours && !v.hours.days.length) {
      toast.error("Choose at least one day");
      return;
    }
    if (v.holiday.from && v.holiday.to && v.holiday.to <= v.holiday.from) {
      toast.error("The holiday must end after it starts");
      return;
    }
    const body = { useHours: v.useHours, hours: v.hours, holiday: { from: fromLocalInput(v.holiday.from) || null, to: fromLocalInput(v.holiday.to) || null, message: v.holiday.message } };
    const updated = await run(() => sellerApi.patch("/me/availability", body), { done: "Opening hours saved" });
    if (updated) {
      setSeller(updated);
      form.reset(hoursValues(updated));
    }
  };
  const disabled = !can("orders");
  const onHoliday = seller.holiday?.to && new Date(seller.holiday.to) > new Date();
  return (
    <Card title="Opening hours" actions={onHoliday ? <Pill label={`Holiday till ${formatDate(seller.holiday.to)}`} tone="amber" /> : null}>
      <Form onSubmit={save}>
        <Toggle disabled={disabled} checked={v.useHours} onChange={(on) => set("useHours", on)} label="Open and close by the clock" hint="Customers can order only in these hours. The Open switch at the top still works on top of this." />
        {v.useHours ? (
          <View style={{ gap: 12, borderRadius: 10, backgroundColor: slate[50], padding: 12 }}>
            <Grid>
              <Field label="Opens at"><DateInput type="time" required disabled={disabled} value={v.hours.open} onChange={(value) => hours("open", value)} /></Field>
              <Field label="Closes at" hint={v.hours.close <= v.hours.open ? "Closes after midnight" : ""}><DateInput type="time" required disabled={disabled} value={v.hours.close} onChange={(value) => hours("close", value)} /></Field>
            </Grid>
            <View accessibilityLabel="Open on" style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {DAYS.map((name, day) => {
                const on = v.hours.days.includes(day);
                return (
                  <Pressable key={name} disabled={disabled} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => flipDay(day)} style={{ borderRadius: 999, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 4, borderColor: on ? gold[500] : colors.border, backgroundColor: on ? gold[100] : "#FFFFFF" }}>
                    <Text size={14} weight={600} color={on ? gold[900] : slate[500]}>{name}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}
        <View style={{ gap: 12 }}>
          <Text size={14} weight={500} color={slate[700]}>Holiday <Text size={14} color={slate[500]}>(the shop is closed between these times)</Text></Text>
          <Field label="From"><DateInput type="datetime" disabled={disabled} value={v.holiday.from} onChange={(value) => holiday("from", value)} /></Field>
          <Field label="To"><DateInput type="datetime" disabled={disabled} value={v.holiday.to} min={v.holiday.from} onChange={(value) => holiday("to", value)} /></Field>
          <Field label="Message for customers"><TextInput disabled={disabled} maxLength={200} placeholder="For example: Closed for Diwali" value={v.holiday.message} onChange={(value) => holiday("message", value)} /></Field>
          {(v.holiday.from || v.holiday.to) && !disabled ? <Button size="sm" variant="ghost" style={{ alignSelf: "flex-start" }} onPress={() => set("holiday", { from: "", to: "", message: "" })}>Clear holiday</Button> : null}
        </View>
        {disabled ? <Text size={14} color={slate[500]}>Only someone who handles orders can change this.</Text> : (
          <View style={{ alignItems: "flex-end" }}><Button submit busy={busy} disabled={!form.dirty}>Save hours</Button></View>
        )}
      </Form>
    </Card>
  );
}

function Password() {
  const { signIn } = useSession();
  const form = useForm({ currentPassword: "", newPassword: "", again: "" });
  const { busy, run } = useAction();
  const save = async () => {
    const { currentPassword, newPassword, again } = form.values;
    if (newPassword !== again) {
      toast.error("The two new passwords are not the same");
      return;
    }
    const data = await run(() => sellerApi.post("/auth/change-password", { currentPassword, newPassword }), { done: "Password changed. Other devices are logged out" });
    if (data) {
      await signIn(data);
      form.reset({ currentPassword: "", newPassword: "", again: "" });
    }
  };
  return (
    <Card title="Password">
      <Form onSubmit={save} style={{ gap: 12 }}>
        <Field label="Current password" required><TextInput type="password" required {...form.bind("currentPassword")} /></Field>
        <Field label="New password" required hint="At least 6 characters"><TextInput type="password" required minLength={6} maxLength={72} {...form.bind("newPassword")} /></Field>
        <Field label="New password again" required><TextInput type="password" required minLength={6} maxLength={72} {...form.bind("again")} /></Field>
        <View style={{ alignItems: "flex-end" }}><Button submit variant="outline" busy={busy}>Change password</Button></View>
      </Form>
    </Card>
  );
}

function DeleteAccount() {
  const { endSession } = useSession();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const { busy, run } = useAction();
  const remove = async () => {
    if (await run(() => sellerApi.del("/account", { password }), { done: "Your account is deleted" })) await endSession();
  };
  return (
    <Card title="Delete account">
      <Text size={14} color={slate[600]}>Your shop, products, staff, counter bills, documents and bank details are removed for good. Past orders stay in SwaadExpress accounts without your name and number. Money you have already earned is sent to your saved bank account or UPI ID.</Text>
      <View style={{ alignItems: "flex-end", marginTop: 12 }}>
        <Button variant="outline" color={red[700]} onPress={() => { setPassword(""); setOpen(true); }}>Delete account</Button>
      </View>
      <FormModal open={open} onClose={() => setOpen(false)} title="Delete your account?" subtitle="This cannot be undone." onSave={remove} saveLabel="Delete for good" danger busy={busy}>
        <Field label="Your password" required><TextInput type="password" required maxLength={72} value={password} onChange={setPassword} autoFocus /></Field>
      </FormModal>
    </Card>
  );
}

export default function Shop() {
  const { seller, setSeller, isOwner, staff } = useSession();
  const form = useForm(() => shopValues(seller));
  const { busy, run } = useAction();
  const rejected = seller.status === "rejected";
  const save = async () => {
    if (!Number.isFinite(Number(form.values.location?.lat))) {
      toast.error("Mark the shop on the map");
      return;
    }
    const updated = await run(() => sellerApi.patch("/me", form.values), { done: rejected ? "Saved and sent for approval again" : "Shop details saved" });
    if (updated) {
      setSeller(updated);
      form.reset(shopValues(updated));
    }
  };
  const page = (footer) => (
    <Page
      title={isOwner ? "My shop" : "My account"}
      subtitle={isOwner ? "Changes to your details are seen by customers straight away." : `${staff?.name} · ${seller.shopName}`}
      actions={<Pill status={seller.status} />}
      footer={footer}
    >
      {isOwner ? <ShopFields form={form} /> : null}
      {seller.status === "approved" ? <Hours /> : null}
      <Password />
      {isOwner ? <DeleteAccount /> : null}
    </Page>
  );
  if (!isOwner) return page(null);
  return (
    <Form onSubmit={save} style={{ flex: 1, gap: 0 }}>
      {page(
        <View style={{ position: "absolute", right: 16, bottom: 12 }}>
          <Button size="lg" submit busy={busy} disabled={!form.dirty} style={shadowLg}>{rejected ? "Save and send again" : "Save details"}</Button>
        </View>,
      )}
    </Form>
  );
}
