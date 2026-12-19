import { useState } from "react"
import { Trash2 } from "lucide-react"
import { toast } from "sonner"
import { useAction } from "../shared/hooks"
import { count } from "../shared/format"
import { Button, Card, Empty, Field, NumberInput, Page, Table, TextInput } from "../shared/ui"
import { sizeName, usePos } from "./context"
import { ItemSearch } from "./pickers"

/** Walk along the shelves: every scan adds one, or the counted number is typed in. */
export default function StockCount() {
  const { api } = usePos()
  const [rows, setRows] = useState([])
  const [note, setNote] = useState("")
  const { busy, run } = useAction()
  const pick = (item) => setRows((now) => (now.some((r) => r.variantId === item.variantId)
    ? now.map((r) => (r.variantId === item.variantId ? { ...r, counted: Number(r.counted || 0) + 1 } : r))
    : [{ ...item, counted: 1 }, ...now]))
  const save = async () => {
    if (rows.some((r) => r.counted === "")) { toast.error("Enter a number for every product"); return }
    const result = await run(() => api.post("/stock-count", { note, items: rows.map((r) => ({ productId: r.productId, variantId: r.variantId, stock: Number(r.counted) })) }))
    if (!result) return
    const failed = new Set(result.failed.map((f) => f.variantId))
    setRows(rows.filter((r) => failed.has(r.variantId)))
    if (failed.size) toast.error(`${failed.size} could not be saved: ${result.failed[0].message}`)
    else { setNote(""); toast.success(`${result.updated} saved`) }
  }
  return (
    <Page title="Stock count" subtitle="Scan each item, or type how many are on the shelf. The stock is set to your number.">
      <Card>
        <ItemSearch onPick={pick} />
        <div className="mt-4 -mx-4">
          <Table
            rows={rows} rowKey={(r) => r.variantId} empty={<Empty title="Nothing counted yet" />}
            columns={[
              { title: "Product", cell: (r) => <>{sizeName(r)}{r.rackCode && <span className="block text-xs text-slate-500">Rack {r.rackCode}</span>}</> },
              { title: "System says", right: true, cell: (r) => count(r.stock) },
              { title: "Counted", cell: (r) => <span className="block w-28"><NumberInput aria-label={`Counted ${r.name}`} value={r.counted} onChange={(counted) => setRows((now) => now.map((x) => (x.variantId === r.variantId ? { ...x, counted } : x)))} /></span> },
              { title: "Difference", right: true, cell: (r) => { const d = Math.round((Number(r.counted || 0) - r.stock) * 1000) / 1000; return <b className={d < 0 ? "text-red-700" : d > 0 ? "text-green-700" : ""}>{d > 0 ? "+" : ""}{count(d)}</b> } },
              { title: "", right: true, cell: (r) => <Button variant="ghost" size="icon" aria-label={`Remove ${r.name}`} onClick={() => setRows((now) => now.filter((x) => x.variantId !== r.variantId))}><Trash2 /></Button> },
            ]}
          />
        </div>
        {rows.length > 0 && (
          <div className="mt-4 flex flex-wrap items-end justify-end gap-3">
            <Field label="Note" className="flex-1 min-w-52"><TextInput maxLength={200} value={note} onChange={setNote} /></Field>
            <Button busy={busy} onClick={save}>Save count</Button>
          </div>
        )}
      </Card>
    </Page>
  )
}
