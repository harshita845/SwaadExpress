// Seller/pages/ProductEdit.jsx
import { useLocalSearchParams } from "expo-router";
import { useMemo } from "react";
import { sellerApi } from "../api/seller";
import { flatten } from "../components/categories";
import ProductForm from "../components/ProductForm";
import { refresh } from "../lib/events";
import { useAction, useQuery } from "../lib/hooks";
import { goBack, Loaded, Page, toast } from "../ui";

export default function ProductEdit() {
  const { id } = useLocalSearchParams();
  const tree = useQuery(() => sellerApi.get("/categories"));
  const categories = useMemo(() => flatten(tree.data || []), [tree.data]);
  const query = useQuery(() => (id ? sellerApi.get(`/products/${id}`) : Promise.resolve({})), [id]);
  const { busy, run } = useAction();
  const save = async (values) => {
    const saved = await run(() => (id ? sellerApi.patch(`/products/${id}`, values) : sellerApi.post("/products", values)));
    if (!saved) return;
    refresh();
    goBack("/products");
    toast.success(saved.approvalStatus === "pending" ? "Saved. SwaadExpress checks it before customers can see it" : "Product saved");
  };
  return (
    <Page back="/products" title={id ? "Edit product" : "Add product"}>
      <Loaded query={query}>
        {(product) => (
          <Loaded query={tree}>
            {() => <ProductForm api={sellerApi} product={id ? product : null} categories={categories} busy={busy} onSave={save} onCancel={() => goBack("/products")} />}
          </Loaded>
        )}
      </Loaded>
    </Page>
  );
}
