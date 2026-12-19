import { useAction, useForm, useQuery } from "../shared/hooks"
import { Button, Card, Field, Loaded, Page, Select, TextInput, Toggle } from "../shared/ui"
import { usePos } from "./context"

const FIELDS = ["invoicePrefix", "footerNote", "paperWidth", "showGst", "roundToRupee"]

function SettingsForm({ data, onSaved }) {
  const { api } = usePos()
  const { values: v, set, bind, reset, dirty } = useForm(() => Object.fromEntries(FIELDS.map((k) => [k, data[k]])))
  const { busy, run } = useAction()
  const save = async (event) => {
    event.preventDefault()
    const saved = await run(() => api.patch("/settings", v), { done: "Settings saved" })
    if (saved) { reset(v); onSaved(saved) }
  }
  return (
    <form onSubmit={save} className="max-w-xl">
      <Card>
        <div className="space-y-4">
          <Field label="Bill numbers start with" hint={`The next bill looks like ${v.invoicePrefix}2627-00001`}><TextInput maxLength={12} {...bind("invoicePrefix")} /></Field>
          <Field label="Line at the bottom of the bill"><TextInput maxLength={200} {...bind("footerNote")} /></Field>
          <Field label="Paper"><Select {...bind("paperWidth")} options={[["58mm", "58 mm roll"], ["80mm", "80 mm roll"], ["A4", "A4"]]} /></Field>
          <Toggle label="Show GST on the bill" checked={v.showGst} onChange={(on) => set("showGst", on)} />
          <Toggle label="Round the total to a whole rupee" checked={v.roundToRupee} onChange={(on) => set("roundToRupee", on)} />
          <div className="flex justify-end"><Button type="submit" busy={busy} disabled={!dirty}>Save</Button></div>
        </div>
      </Card>
    </form>
  )
}

export default function CounterSettings() {
  const { api } = usePos()
  const query = useQuery(() => api.get("/settings"))
  return <Page title="Counter settings"><Loaded query={query}>{(data) => <SettingsForm data={data} onSaved={query.setData} />}</Loaded></Page>
}
