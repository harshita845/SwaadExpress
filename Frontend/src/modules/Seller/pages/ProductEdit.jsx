import { useMemo } from "react"
import { useNavigate, useParams } from "react-router-dom"
import { toast } from "sonner"
import { flatten } from "../../Grocery/shared/categories"
import ProductForm from "../../Grocery/shared/ProductForm"
import { useAction, useQuery } from "../../Grocery/shared/hooks"
import { Loaded, Page } from "../../Grocery/shared/ui"
import { BASE, refresh, sellerApi } from "../api"

export default function ProductEdit() {
  const { id } = useParams()
  const navigate = useNavigate()
  const tree = useQuery(() => sellerApi.get("/categories"))
  const categories = useMemo(() => flatten(tree.data || []), [tree.data])
  const query = useQuery(() => (id ? sellerApi.get(`/products/${id}`) : Promise.resolve({})), [id])
  const { busy, run } = useAction()
  const save = async (values) => {
    const saved = await run(() => (id ? sellerApi.patch(`/products/${id}`, values) : sellerApi.post("/products", values)))
    if (!saved) return
    refresh()
    navigate(`${BASE}/products`, { replace: true })
    toast.success(saved.approvalStatus === "pending" ? "Saved. SwaadExpress checks it before customers can see it" : "Product saved")
  }
  return (
    <Page back={`${BASE}/products`} title={id ? "Edit product" : "Add product"}>
      <Loaded query={query}>
        {(product) => (
          <Loaded query={tree}>
            {() => <ProductForm api={sellerApi} product={id ? product : null} categories={categories} busy={busy} onSave={save} onCancel={() => navigate(-1)} />}
          </Loaded>
        )}
      </Loaded>
    </Page>
  )
}
