import { useNavigate, useParams } from "react-router-dom"
import { adminApi } from "../../shared/api"
import { useAction, useForm, useQuery } from "../../shared/hooks"
import { NEW_SHOP, ShopFields, shopValues } from "../../shared/ShopForm"
import { Button, Field, Loaded, Page, TextInput } from "../../shared/ui"
import { GROCERY_ADMIN as BASE } from "../menu"

function Form({ seller }) {
  const navigate = useNavigate()
  const { busy, run } = useAction()
  const form = useForm(() => (seller ? { ...shopValues(seller), phone: seller.phone || "" } : { ...NEW_SHOP, phone: "", password: "" }))
  const save = async (event) => {
    event.preventDefault()
    const result = await run(() => (seller ? adminApi.patch(`/sellers/${seller._id}`, form.values) : adminApi.post("/sellers", form.values)), { done: seller ? "Seller saved" : "Seller added" })
    if (result) navigate(`${BASE}/sellers/${seller?._id || result._id}`, { replace: true })
  }
  return (
    <form onSubmit={save} className="space-y-4">
      <ShopFields form={form}>
        <Field label="Mobile number" required hint="The seller signs in with this number"><TextInput required type="tel" inputMode="numeric" pattern="[6-9][0-9]{9}" title="10-digit mobile number" maxLength={10} autoComplete="off" {...form.bind("phone")} /></Field>
        {!seller && (
          <Field label="First password" required hint="Give it to the seller; they can change it"><TextInput required minLength={6} maxLength={72} autoComplete="new-password" {...form.bind("password")} /></Field>
        )}
      </ShopFields>
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={() => navigate(-1)}>Cancel</Button>
        <Button type="submit" busy={busy}>{seller ? "Save seller" : "Add seller"}</Button>
      </div>
    </form>
  )
}

export default function SellerForm() {
  const { id } = useParams()
  const query = useQuery(() => (id ? adminApi.get(`/sellers/${id}`) : Promise.resolve({})), [id])
  return (
    <Page back={id ? `${BASE}/sellers/${id}` : `${BASE}/sellers`} title={id ? "Edit seller" : "Add seller"} subtitle={id ? "" : "A seller added here is approved at once"}>
      <Loaded query={query}>{(data) => <Form seller={data.seller} />}</Loaded>
    </Page>
  )
}
