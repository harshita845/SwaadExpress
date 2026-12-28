import { useState } from "react"
import { Link, useParams } from "react-router-dom"
import { Heart, RotateCcw, Share2, Store } from "lucide-react"
import { toast } from "sonner"
import { cn } from "@food/utils/utils"
import { useQuery } from "../../shared/hooks"
import { formatDate } from "../../shared/format"
import { publicApi } from "../api"
import { Screen } from "../Layout"
import { shopLink } from "../links"
import { useStore } from "../store"
import { Button, CARD, GOLD_TEXT, Loaded, Picture, Price, ProductRow, Rating, SectionTitle, Skeleton, SOFT_TEXT, Stepper } from "../ui"

function Gallery({ product }) {
  const [index, setIndex] = useState(0)
  const images = product.images.length ? product.images : [""]
  return (
    <div>
      <Picture width={600} src={images[index]} alt={product.name} className={cn(CARD, "aspect-square w-full !bg-white p-4")} />
      {images.length > 1 && (
        <div className="mt-3 flex gap-2 overflow-x-auto scrollbar-hide">
          {images.map((src, i) => (
            <button key={src} type="button" onClick={() => setIndex(i)} aria-label={`Picture ${i + 1}`} aria-pressed={i === index} className={cn("shrink-0 overflow-hidden rounded-xl border-2", i === index ? "border-[#D4AF37]" : "border-transparent")}><Picture src={src} className="h-16 w-16 bg-white" /></button>
          ))}
        </div>
      )}
    </div>
  )
}

export function ReviewList({ reviews }) {
  return (
    <ul className="space-y-3">
      {reviews.map((r) => (
        <li key={r._id} className={cn(CARD, "p-4")}>
          <p className="flex items-center gap-2 text-sm font-bold">{r.userName}<Rating value={r.rating} /><span className={cn("ml-auto text-xs font-normal", SOFT_TEXT)}>{formatDate(r.createdAt)}</span></p>
          {r.comment && <p className="mt-1.5 text-sm text-gray-700 dark:text-gray-300">{r.comment}</p>}
          {r.images?.length > 0 && <div className="mt-2 flex gap-2">{r.images.map((src) => <Picture key={src} src={src} fit="object-cover" className="h-16 w-16 rounded-lg" />)}</div>}
        </li>
      ))}
    </ul>
  )
}

function Reviews({ productId, first }) {
  const [pages, setPages] = useState([first])
  const [busy, setBusy] = useState(false)
  const last = pages[pages.length - 1]
  const reviews = pages.flatMap((p) => p.items)
  if (!reviews.length) return null
  const more = async () => {
    setBusy(true)
    try {
      const next = await publicApi.get(`/products/${productId}/reviews`, { page: last.page + 1, limit: last.limit })
      setPages((now) => [...now, next])
    } catch (err) { toast.error(err.message) } finally { setBusy(false) }
  }
  return (
    <section>
      <SectionTitle title="Reviews" subtitle={`${last.total} from customers`} />
      <ReviewList reviews={reviews} />
      {last.page < last.totalPages && <Button tone="line" className="mt-3" busy={busy} onClick={more}>More reviews</Button>}
    </section>
  )
}

function Details({ data: { product, seller, similar, reviews } }) {
  const { quantities, setQuantity } = useStore()
  const [variantId, setVariantId] = useState(() => (product.variants.find((v) => v.inStock) || product.variants[0])._id)
  const variant = product.variants.find((v) => v._id === variantId)
  const quantity = quantities[variantId]
  const problem = !product.deliverable ? `${seller.shopName} does not deliver to your place right now` : !variant.inStock && !quantity ? "Out of stock" : ""
  const buy = problem
    ? <p className="text-sm font-semibold text-red-600 dark:text-red-400">{problem}</p>
    : <Stepper label={product.name} quantity={quantity} max={variant.maxQuantity} onChange={(n) => setQuantity(product._id, variantId, n, seller)} className="h-11 min-w-[112px]" />

  return (
    <div className="space-y-8">
      <div className="grid gap-6 md:grid-cols-2 lg:gap-10">
        <Gallery product={product} />
        <div>
          {product.brand && <p className={cn("text-xs font-bold uppercase tracking-wide", GOLD_TEXT)}>{product.brand}</p>}
          <h2 className="mt-1 text-xl font-extrabold leading-snug md:text-2xl">{product.name}</h2>
          <div className="mt-2"><Rating value={product.ratingAverage} count={product.ratingCount} /></div>
          {product.variants.length > 1 && (
            <div role="radiogroup" aria-label="Size" className="mt-4 flex flex-wrap gap-2">
              {product.variants.map((v) => (
                <button key={v._id} type="button" role="radio" aria-checked={v._id === variantId} onClick={() => setVariantId(v._id)} className={cn("rounded-xl border px-4 py-2 text-left text-sm", v._id === variantId ? "border-[#B8902A] bg-[#FBF7EB] dark:bg-[#8C6914]/20" : "border-[#ECE5D3] dark:border-[#2A2418]", !v.inStock && "opacity-50")}>
                  <span className="block font-semibold">{v.name}</span><Price price={v.price} mrp={v.mrp} />
                </button>
              ))}
            </div>
          )}
          <div className={cn(CARD, "mt-5 flex items-center justify-between gap-4 p-4")}>
            <div>
              <Price big price={variant.price} mrp={variant.mrp} />
              <p className={cn("text-xs", SOFT_TEXT)}>{[variant.name, "Inclusive of taxes"].filter(Boolean).join(" · ")}{variant.discountPercent > 0 && <span className="ml-2 font-bold text-[#067647] dark:text-[#48c479]">{variant.discountPercent}% off</span>}</p>
            </div>
            {buy}
          </div>
          <Link to={shopLink(seller)} className={cn(CARD, "mt-3 flex items-center gap-3 p-4")}>
            <Store className={cn("h-5 w-5", GOLD_TEXT)} />
            <span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold">{seller.shopName}</span><span className={cn("text-xs", SOFT_TEXT)}>{[seller.locality || seller.city, seller.distanceKm !== null && `${seller.distanceKm} km away`].filter(Boolean).join(" · ")}</span></span>
            <Rating value={seller.ratingAverage} />
          </Link>
          <p className={cn("mt-3 flex items-center gap-2 px-1 text-xs", SOFT_TEXT)}><RotateCcw className="h-4 w-4" />{product.isReturnable ? "This item can be returned after delivery" : "This item cannot be returned"}</p>
          {product.description && <div className="mt-5"><h3 className="text-sm font-bold">About this product</h3><p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-gray-600 dark:text-gray-300">{product.description}</p></div>}
          {(product.manufacturedAt || product.expiresAt) && (
            <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
              {[["Packed on", product.manufacturedAt], ["Best before", product.expiresAt]].filter(([, date]) => date).map(([label, date]) => <div key={label}><dt className={cn("text-xs", SOFT_TEXT)}>{label}</dt><dd className="font-semibold">{formatDate(date)}</dd></div>)}
            </dl>
          )}
        </div>
      </div>
      {similar.length > 0 && <section><SectionTitle title="You may also like" /><ProductRow products={similar} /></section>}
      <Reviews productId={product._id} first={reviews} />
    </div>
  )
}

export default function Product() {
  const { id } = useParams()
  const { place, wishlist, toggleWish } = useStore()
  const query = useQuery(() => publicApi.get(`/products/${id}`, place), [id, place], { cacheKey: `grocery:product:${id}:${place?.lat ?? ""},${place?.lng ?? ""}` })
  const product = query.data?.product
  const current = product && (product._id === id || product.slug === id)
  const wished = current && wishlist.has(product._id)
  const round = "flex h-10 w-10 items-center justify-center rounded-full border border-[#ECE5D3] bg-white dark:border-[#2A2418] dark:bg-[#151310]"

  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: product.name, url: window.location.href })
      else { await navigator.clipboard.writeText(window.location.href); toast.success("Link copied") }
    } catch { /* closed without sharing */ }
  }

  return (
    <Screen title={current ? product.name : "Product"} action={current && (
      <div className="flex gap-2">
        <button type="button" aria-label="Share" onClick={share} className={round}><Share2 className="h-4 w-4" /></button>
        <button type="button" aria-label={wished ? "Remove from wishlist" : "Save to wishlist"} aria-pressed={wished} onClick={() => toggleWish(product._id)} className={round}><Heart className={cn("h-4 w-4", wished && "fill-red-500 text-red-500")} /></button>
      </div>
    )}>
      <Loaded query={current || query.error ? query : { ...query, data: null, loading: true }} skeleton={<div className="grid gap-6 md:grid-cols-2"><Skeleton className="aspect-square" /><Skeleton className="h-80" /></div>}>
        {(data) => <Details key={data.product._id} data={data} />}
      </Loaded>
    </Screen>
  )
}
