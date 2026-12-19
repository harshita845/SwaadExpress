// Grocery/shared/StockModal.jsx
import { useState } from "react";
import { useAction } from "../lib/hooks";
import { Field, FormModal, NumberInput, TextInput } from "../ui";

/** Sets the counted stock of every size of one product. Only changed numbers are sent. */
export default function StockModal({ product, api, onClose, onSaved }) {
  const [counts, setCounts] = useState(() => Object.fromEntries(product.variants.map((v) => [v._id, String(v.stock)])));
  const [note, setNote] = useState("");
  const { busy, run } = useAction();
  const save = async () => {
    const changed = product.variants.filter((v) => counts[v._id] !== "" && Number(counts[v._id]) !== v.stock);
    const saved = await run(async () => {
      for (const v of changed) await api.put(`/products/${product._id}/stock`, { variantId: v._id, stock: Number(counts[v._id]), note });
    }, { done: changed.length ? "Stock saved" : "" });
    if (saved) onSaved();
  };
  return (
    <FormModal open onClose={onClose} title="Stock" subtitle={product.name} onSave={save} busy={busy}>
      {product.variants.map((v) => (
        <Field key={v._id} label={v.name || "In stock"} hint={`Now ${v.stock}${v.rackCode ? `, rack ${v.rackCode}` : ""}`}>
          <NumberInput required value={counts[v._id]} onChange={(stock) => setCounts({ ...counts, [v._id]: stock })} />
        </Field>
      ))}
      <Field label="Note"><TextInput maxLength={200} placeholder="For example: 2 packets damaged" value={note} onChange={setNote} /></Field>
    </FormModal>
  );
}
