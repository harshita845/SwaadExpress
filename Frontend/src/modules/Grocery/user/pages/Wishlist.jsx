import { Link } from "react-router-dom"
import { Heart } from "lucide-react"
import { useQuery } from "../../shared/hooks"
import { userApi } from "../api"
import { Screen } from "../Layout"
import { useStore } from "../store"
import { Button, Empty, GridSkeleton, Loaded, ProductGrid } from "../ui"

export default function Wishlist() {
  const { place, wishlist } = useStore()
  const query = useQuery(() => userApi.get("/wishlist", place), [place])
  return (
    <Screen title="Wishlist">
      <Loaded query={query} skeleton={<GridSkeleton />}>
        {({ items }) => {
          const saved = wishlist.size ? items.filter((p) => wishlist.has(p._id)) : items
          return saved.length ? <ProductGrid products={saved} /> : <Empty icon={Heart} title="Nothing saved yet" text="Tap the heart on a product to find it here later."><Button as={Link} to="/grocery">Start shopping</Button></Empty>
        }}
      </Loaded>
    </Screen>
  )
}
