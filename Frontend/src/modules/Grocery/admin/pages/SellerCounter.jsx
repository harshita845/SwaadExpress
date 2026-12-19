import { useMemo } from "react"
import { Link, useParams } from "react-router-dom"
import { ArrowLeft } from "lucide-react"
import { adminClient } from "@/services/api/axios.js"
import { adminApi, makeApi } from "../../shared/api"
import { useQuery } from "../../shared/hooks"
import { Loaded } from "../../shared/ui"
import Counter from "../../pos"
import { GROCERY_ADMIN as BASE } from "../menu"

const everything = () => true

/** One shop's counter, opened by the admin. Bills made here are marked as made by the admin. */
export default function SellerCounter() {
  const { id } = useParams()
  const query = useQuery(() => adminApi.get(`/sellers/${id}`), [id])
  const api = useMemo(() => makeApi(adminClient, `/grocery/admin/sellers/${id}/pos`), [id])
  return (
    <Loaded query={query}>
      {({ seller }) => (
        <>
          <p className="flex items-center gap-2 bg-gold-50 px-4 py-2 text-sm text-slate-700 lg:px-6">
            <Link to={`${BASE}/sellers/${id}`} className="inline-flex items-center gap-1 font-semibold text-gold-800 hover:underline"><ArrowLeft className="w-4 h-4" />{seller.shopName}</Link>
            You are working in this shop&apos;s counter.
          </p>
          <Counter key={id} api={api} base={`${BASE}/sellers/${id}/counter`} shop={seller} can={everything} />
        </>
      )}
    </Loaded>
  )
}
