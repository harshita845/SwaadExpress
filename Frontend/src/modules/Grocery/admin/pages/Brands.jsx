import { useState } from "react"
import { Pencil, Plus, Trash2 } from "lucide-react"
import { adminApi } from "../../shared/api"
import { useAction, useFilters, useForm, useQuery } from "../../shared/hooks"
import { Button, ConfirmButton, Empty, Field, FormModal, ListCard, Page, Picture, Pill, SearchBox, TextInput, Toggle, Uploader } from "../../shared/ui"

function BrandForm({ brand, onClose, onSaved }) {
  const { busy, run } = useAction()
  const { values, bind, set } = useForm({ name: brand.name || "", logo: brand.logo || "", isActive: brand.isActive ?? true })
  const save = async () => { if (await run(() => (brand._id ? adminApi.patch(`/brands/${brand._id}`, values) : adminApi.post("/brands", values)), { done: "Brand saved" })) onSaved() }
  return (
    <FormModal open onClose={onClose} busy={busy} onSave={save} title={brand._id ? "Edit brand" : "Add brand"}>
      <Field label="Name" required hint={brand._id ? "Renaming also changes it on every product" : ""}><TextInput required maxLength={80} autoFocus {...bind("name")} /></Field>
      <Field group label="Logo"><Uploader folder="grocery/brands" {...bind("logo")} /></Field>
      <Toggle label="Shown in search and lists" checked={values.isActive} onChange={(on) => set("isActive", on)} />
    </FormModal>
  )
}

export default function Brands() {
  const [f, setFilters] = useFilters()
  const [editing, setEditing] = useState(null)
  const query = useQuery(() => adminApi.get("/brands", { page: f.page, q: f.q }), [JSON.stringify(f)])
  return (
    <Page title="Brands" subtitle="New brands also appear here when a seller types them" actions={<Button onClick={() => setEditing({})}><Plus />Add brand</Button>}>
      <ListCard
        query={query} onPage={(page) => setFilters({ page })} onRow={setEditing} empty={<Empty title="No brands yet" />}
        filters={<SearchBox value={f.q} onChange={(q) => setFilters({ q })} placeholder="Brand name" />}
        columns={[
          { title: "Brand", cell: (b) => <div className="flex items-center gap-3"><Picture src={b.logo} /><span className="font-semibold text-slate-900">{b.name}</span></div> },
          { title: "Added by", cell: (b) => (b.createdBySeller ? "Seller" : "Admin") },
          { title: "Status", cell: (b) => <Pill label={b.isActive ? "Shown" : "Hidden"} tone={b.isActive ? "green" : "gray"} /> },
          {
            title: "",
            right: true,
            cell: (b) => (
              <div className="inline-flex items-center gap-1">
                <Button size="sm" variant="ghost" aria-label={`Edit ${b.name}`}><Pencil />Edit</Button>
                <ConfirmButton
                  size="icon-sm"
                  variant="ghost"
                  danger
                  aria-label={`Delete ${b.name}`}
                  title={`Delete ${b.name}?`}
                  body="Only a brand with no active products can be deleted."
                  confirmLabel="Delete"
                  done="Brand deleted"
                  onConfirm={async () => {
                    await adminApi.del(`/brands/${b._id}`)
                    query.reload()
                  }}
                >
                  <Trash2 />
                </ConfirmButton>
              </div>
            ),
          },
        ]}
      />
      {editing && <BrandForm brand={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); query.reload() }} />}
    </Page>
  )
}
