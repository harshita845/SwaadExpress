import { useQuery } from "../../shared/hooks"
import { publicApi } from "../api"
import { Screen } from "../Layout"
import { categoryLink } from "../links"
import { CategoryTile, Empty, Loaded, SectionTitle } from "../ui"

export default function Categories() {
  const query = useQuery(() => publicApi.get("/categories"), [], { cacheKey: "grocery:categories" })
  return (
    <Screen title="Categories">
      <Loaded query={query}>
        {(tree) => {
          const filled = tree.filter((h) => h.children.length)
          if (!filled.length) return <Empty title="Categories are coming soon" />
          return (
            <div className="space-y-8">
              {filled.map((header) => (
                <section key={header._id}>
                  <SectionTitle title={header.name} to={categoryLink(header)} />
                  <div className="grid grid-cols-4 gap-3 sm:grid-cols-6 lg:grid-cols-8">{header.children.map((c) => <CategoryTile key={c._id} category={c} to={categoryLink(c)} />)}</div>
                </section>
              ))}
            </div>
          )
        }}
      </Loaded>
    </Screen>
  )
}
