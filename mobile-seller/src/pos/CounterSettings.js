// Grocery/pos/CounterSettings.jsx
import { View } from "react-native";
import { useAction, useForm, useQuery } from "../lib/hooks";
import { Button, Card, Field, Form, Loaded, Page, TextInput, Toggle } from "../ui";
import { Select } from "../ui/inputs";
import { usePos } from "./context";

const FIELDS = ["invoicePrefix", "footerNote", "paperWidth", "showGst", "roundToRupee"];

function SettingsForm({ data, onSaved }) {
  const { api } = usePos();
  const { values: v, set, bind, reset, dirty } = useForm(() => Object.fromEntries(FIELDS.map((k) => [k, data[k]])));
  const { busy, run } = useAction();
  const save = async () => {
    const saved = await run(() => api.patch("/settings", v), { done: "Settings saved" });
    if (saved) {
      reset(v);
      onSaved(saved);
    }
  };
  return (
    <Card>
      <Form onSubmit={save}>
        <Field label="Bill numbers start with" hint={`The next bill looks like ${v.invoicePrefix}2627-00001`}><TextInput maxLength={12} {...bind("invoicePrefix")} /></Field>
        <Field label="Line at the bottom of the bill"><TextInput maxLength={200} {...bind("footerNote")} /></Field>
        <Field label="Paper"><Select accessibilityLabel="Paper" {...bind("paperWidth")} options={[["58mm", "58 mm roll"], ["80mm", "80 mm roll"], ["A4", "A4"]]} /></Field>
        <Toggle label="Show GST on the bill" checked={v.showGst} onChange={(on) => set("showGst", on)} />
        <Toggle label="Round the total to a whole rupee" checked={v.roundToRupee} onChange={(on) => set("roundToRupee", on)} />
        <View style={{ alignItems: "flex-end" }}><Button submit busy={busy} disabled={!dirty}>Save</Button></View>
      </Form>
    </Card>
  );
}

export default function CounterSettings() {
  const { api } = usePos();
  const query = useQuery(() => api.get("/settings"));
  return <Page title="Counter settings"><Loaded query={query}>{(data) => <SettingsForm data={data} onSaved={query.setData} />}</Loaded></Page>;
}
