import { useState } from "react"
import { useNavigate, useParams, useSearchParams } from "react-router-dom"
import { toast } from "sonner"
import { adminApi } from "../../shared/api"
import { useAction, useQuery } from "../../shared/hooks"
import ProductForm from "../../shared/ProductForm"
import { Card, Field, Loaded, Page } from "../../shared/ui"
import { GROCERY_ADMIN as BASE } from "../menu"
import { EntityPicker, useCategories } from "../pickers"

/** The admin adds a product for a shop, or corrects one. No approval is needed for either. */
export default function ProductEdit() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [sellerId, setSellerId] = useState(params.get("sellerId") || "")
  const categories = useCategories()
  const query = useQuery(() => (id ? adminApi.get(`/products/${id}`) : Promise.resolve({})), [id])
  const { busy, run } = useAction()
  const save = async (values) => {
    if (!id && !sellerId) { toast.error("Choose the shop that sells this product"); return }
    if (await run(() => (id ? adminApi.put(`/products/${id}`, values) : adminApi.post("/products", { ...values, sellerId })), { done: id ? "Product saved" : "Product added" })) navigate(id ? -1 : `${BASE}/products?sellerId=${sellerId}`, { replace: !id })
  }
  return (
    <Page back={`${BASE}/products`} title={id ? "Edit product" : "Add product"} subtitle={id ? "" : "Customers can buy it as soon as it is saved"}>
      <Loaded query={query}>
        {(product) => (
          <Loaded query={categories}>
            {() => (
              <ProductForm api={adminApi} product={id ? product : null} categories={categories.list} busy={busy} onSave={save} onCancel={() => navigate(-1)}>
                {!id && <Card><Field group label="Shop" required><EntityPicker kind="sellers" max={1} value={sellerId ? [sellerId] : []} onChange={([next]) => setSellerId(next || "")} /></Field></Card>}
              </ProductForm>
            )}
          </Loaded>
        )}
      </Loaded>
    </Page>
  )
}
