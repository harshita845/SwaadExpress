import Counter from "../../Grocery/pos"
import { BASE, counterApi } from "../api"
import { useSession } from "../session"

/** The shop counter (billing, parties, purchases, reports). The same screens are used by the admin. */
export default function SellerCounter() {
  const { seller, can } = useSession()
  return <Counter api={counterApi} base={`${BASE}/counter`} shop={seller} can={can} />
}
