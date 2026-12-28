import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { Link } from "react-router-dom"
import { ChevronDown, Heart, Loader2, Minus, Plus, ShoppingBasket, Star, X } from "lucide-react"
import { cn } from "@food/utils/utils"
import { getMediaUrl, sizedMediaUrl } from "@/shared/utils/media.js"
import { money } from "../shared/format"
import { inkOn } from "../shared/banner"
import { useStore } from "./store"

export const CARD = "rounded-2xl border border-[#ECE5D3] bg-white dark:border-[#2A2418] dark:bg-[#151310]"
export const GOLD_TEXT = "text-[#8C6914] dark:text-[#F3D27A]"
export const SOFT_TEXT = "text-gray-500 dark:text-gray-400"
export const INPUT = "w-full rounded-xl border border-[#ECE5D3] bg-white px-4 py-3 text-base text-gray-900 outline-none focus:border-[#B8902A] dark:border-[#2A2418] dark:bg-[#0F0D0A] dark:text-white"

export function Picture({ src, alt = "", className = "", fit = "object-contain", eager = false, width = 200 }) {
  // The size it is shown in; the original only if that one does not load.
  const [failed, setFailed] = useState([])
  const original = src ? getMediaUrl(src) : ""
  const url = [sizedMediaUrl(original, width), original].find((u) => u && !failed.includes(u))
  if (!url) {
    return (
      <span className={cn("flex items-center justify-center bg-[#F6F1E4] text-[#B8902A]/60 dark:bg-[#1F1A10]", className)}>
        <ShoppingBasket className="h-1/3 w-1/3 max-h-12 max-w-12" aria-label={alt || undefined} />
      </span>
    )
  }
  return <img src={url} alt={alt} loading={eager ? "eager" : "lazy"} decoding="async" fetchPriority={eager ? "high" : "auto"} onError={() => setFailed((was) => [...was, url])} className={cn(fit, className)} />
}

export function Button({ tone = "gold", busy, className, children, disabled, as: Tag = "button", ...props }) {
  const tones = {
    gold: "bg-gold-gradient text-[#17130B]",
    line: "border border-[#B8902A]/60 text-[#8C6914] dark:text-[#F3D27A]",
    quiet: "bg-[#F6EDCF] text-[#7A5C12] dark:bg-[#8C6914]/25 dark:text-[#F3D27A]",
    danger: "border border-red-300 text-red-600 dark:border-red-900 dark:text-red-400",
  }
  return (
    <Tag
      {...(Tag === "button" ? { type: "button", disabled: disabled || busy } : {})} {...props}
      className={cn("inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold transition active:scale-[0.98] disabled:opacity-50", tones[tone], className)}
    >
      {busy && <Loader2 className="h-4 w-4 animate-spin" />}{children}
    </Tag>
  )
}

export const Skeleton = ({ className }) => <div className={cn("animate-pulse rounded-2xl bg-[#EFE8D6] dark:bg-[#1C1810]", className)} />
export const Spinner = () => <div className="flex justify-center py-24"><Loader2 className={cn("h-8 w-8 animate-spin", GOLD_TEXT)} aria-label="Loading" /></div>

export function Empty({ icon: Icon = ShoppingBasket, title, text, children }) {
  return (
    <div className="mx-auto flex max-w-sm flex-col items-center px-6 py-16 text-center">
      <span className="mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-[#F6EDCF] dark:bg-[#8C6914]/20"><Icon className={cn("h-9 w-9", GOLD_TEXT)} /></span>
      <h2 className="text-lg font-bold text-gray-900 dark:text-white">{title}</h2>
      {text && <p className={cn("mt-1.5 text-sm", SOFT_TEXT)}>{text}</p>}
      {children && <div className="mt-5 flex flex-wrap justify-center gap-3">{children}</div>}
    </div>
  )
}

/** Shows loading, the error with a retry, or the page itself. */
export function Loaded({ query, skeleton = <Spinner />, children }) {
  if (query.data) return children(query.data)
  if (query.loading) return skeleton
  return <Empty title="Something went wrong" text={query.error}><Button onClick={query.reload}>Try again</Button></Empty>
}

export const Rating = ({ value, count }) => (value > 0 ? (
  <span className="inline-flex items-center gap-1 rounded-md bg-[#067647]/10 px-1.5 py-0.5 text-[11px] font-bold text-[#067647] dark:text-[#48c479]">
    <Star className="h-3 w-3 fill-current" />{value}{count > 0 && <span className="font-medium opacity-70">({count})</span>}
  </span>
) : null)

export function Price({ price, mrp, big, compact }) {
  if (compact) {
    return (
      <span className="flex min-w-0 flex-col leading-none">
        {mrp > price && <span className={cn("text-[10px] leading-tight line-through", SOFT_TEXT)}>{money(mrp)}</span>}
        <span className="text-[13px] font-extrabold leading-tight text-gray-900 dark:text-white">{money(price)}</span>
      </span>
    )
  }
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-1.5">
      <span className={cn("font-extrabold text-gray-900 dark:text-white", big ? "text-2xl" : "text-sm")}>{money(price)}</span>
      {mrp > price && <span className={cn("line-through", SOFT_TEXT, big ? "text-sm" : "text-xs")}>{money(mrp)}</span>}
    </span>
  )
}

export function Stepper({ quantity, max = 999, onChange, onMore, label = "", compact, className }) {
  if (!quantity) {
    return (
      <button
        type="button"
        onClick={onMore || (() => onChange(1))}
        aria-label={`Add ${label}`}
        className={cn(
          compact
            ? "h-7 min-w-[54px] shrink-0 rounded-lg border border-[#B8902A] bg-[#FBF7EB] px-2.5 text-[11px] font-extrabold uppercase tracking-wide text-[#8C6914] transition active:scale-95 dark:bg-[#8C6914]/15 dark:text-[#F3D27A]"
            : "h-9 min-w-[76px] rounded-xl border border-[#B8902A] bg-[#FBF7EB] px-4 text-[13px] font-extrabold uppercase tracking-wide text-[#8C6914] transition active:scale-95 dark:bg-[#8C6914]/15 dark:text-[#F3D27A]",
          className,
        )}
      >
        Add
      </button>
    )
  }
  return (
    <span className={cn(compact ? "inline-flex h-7 min-w-[60px] shrink-0 items-center justify-between rounded-lg bg-gold-gradient text-[#17130B]" : "inline-flex h-9 min-w-[76px] items-center justify-between rounded-xl bg-gold-gradient text-[#17130B]", className)}>
      <button type="button" aria-label={`Remove one ${label}`} onClick={onMore || (() => onChange(quantity - 1))} className={cn("flex items-center justify-center", compact ? "h-7 w-5" : "h-9 w-8")}><Minus className={compact ? "h-3 w-3" : "h-4 w-4"} strokeWidth={3} /></button>
      <span className={cn("text-center font-extrabold", compact ? "min-w-3.5 text-[12px]" : "min-w-4 text-sm")} aria-live="polite"><span key={quantity} className="grocery-pop inline-block">{quantity}</span></span>
      <button type="button" aria-label={`Add one ${label}`} disabled={!onMore && quantity >= max} onClick={onMore || (() => onChange(quantity + 1))} className={cn("flex items-center justify-center disabled:opacity-35", compact ? "h-7 w-5" : "h-9 w-8")}><Plus className={compact ? "h-3 w-3" : "h-4 w-4"} strokeWidth={3} /></button>
    </span>
  )
}

/** A panel from the bottom on phones, centred on larger screens. */
export function Sheet({ title, onClose, children, footer }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose() }
    const before = document.body.style.overflow
    document.body.style.overflow = "hidden"
    window.addEventListener("keydown", onKey)
    return () => { document.body.style.overflow = before; window.removeEventListener("keydown", onKey) }
  }, [onClose])
  return createPortal(
    <div className="fixed inset-0 z-[400] flex items-end justify-center bg-black/60 sm:items-center sm:p-6" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()} className="flex max-h-[88dvh] w-full flex-col rounded-t-3xl bg-white dark:bg-[#151310] sm:max-w-lg sm:rounded-3xl">
        <div className="flex items-center justify-between border-b border-[#ECE5D3] px-5 py-4 dark:border-[#2A2418]">
          <h2 className="text-base font-bold text-gray-900 dark:text-white">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-full bg-gray-100 p-1.5 text-gray-600 dark:bg-white/10 dark:text-gray-300"><X className="h-4 w-4" /></button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-5">{children}</div>
        {footer && <div className="border-t border-[#ECE5D3] p-4 pb-[max(env(safe-area-inset-bottom),16px)] dark:border-[#2A2418]">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}

function VariantSheet({ product, onClose }) {
  const { quantities, setQuantity } = useStore()
  return (
    <Sheet title={product.name} onClose={onClose}>
      <ul className="space-y-3">
        {product.variants.map((v) => (
          <li key={v._id} className={cn(CARD, "flex items-center justify-between gap-3 p-3")}>
            <div>
              <p className="text-sm font-semibold text-gray-900 dark:text-white">{v.name || "Standard"}{v.discountPercent > 0 && <span className="ml-2 text-xs font-bold text-[#067647] dark:text-[#48c479]">{v.discountPercent}% off</span>}</p>
              <Price price={v.price} mrp={v.mrp} />
            </div>
            {v.inStock || quantities[v._id]
              ? <Stepper label={`${product.name} ${v.name}`} quantity={quantities[v._id]} max={v.maxQuantity} onChange={(n) => setQuantity(product._id, v._id, n, product.seller)} />
              : <span className={cn("text-xs font-semibold", SOFT_TEXT)}>Out of stock</span>}
          </li>
        ))}
      </ul>
    </Sheet>
  )
}

export function ProductCard({ product, className }) {
  const { quantities, setQuantity, wishlist, toggleWish, conflictSeq } = useStore()
  const [choosingAt, setChoosingAt] = useState(null)
  const choosing = choosingAt !== null && choosingAt === conflictSeq
  const main = product.variants.find((v) => v.inStock) || product.variants[0]
  const many = product.variants.length > 1
  const quantity = product.variants.reduce((sum, v) => sum + (quantities[v._id] || 0), 0)
  const wished = wishlist.has(product._id)
  if (!main) return null
  return (
    <article className={cn(CARD, "group/card relative flex min-w-0 flex-col overflow-hidden transition duration-300 hover:-translate-y-0.5 hover:border-[#D4AF37]/70 hover:shadow-lg", className)}>
      <Link to={`/grocery/product/${product._id}`} className="block">
        <Picture src={product.image} alt={product.name} className={cn("aspect-[4/3] w-full bg-white p-1.5 transition duration-500 group-hover/card:scale-105", !product.inStock && "opacity-40 grayscale")} />
      </Link>
      {main.discountPercent > 0 && <span className="absolute left-0 top-2 rounded-r-md bg-gold-gradient px-1.5 py-0.5 text-[9px] font-extrabold leading-tight text-[#17130B]">{main.discountPercent}% OFF</span>}
      <button type="button" onClick={() => toggleWish(product._id)} aria-pressed={wished} aria-label={wished ? "Remove from wishlist" : "Save to wishlist"} className="absolute right-1.5 top-1.5 rounded-full bg-white/90 p-1 text-gray-400 shadow-sm dark:bg-black/60">
        <Heart key={wished} className={cn("h-3.5 w-3.5", wished && "grocery-pop fill-red-500 text-red-500")} />
      </button>
      <div className="flex flex-1 flex-col p-2 pt-1.5">
        <Link to={`/grocery/product/${product._id}`} className="line-clamp-2 text-[12px] font-semibold leading-[1.2] text-gray-900 dark:text-white">{product.name}</Link>
        <button type="button" disabled={!many} onClick={() => setChoosingAt(conflictSeq)} className={cn("mt-0.5 flex min-h-4 items-center gap-0.5 text-left text-[11px] leading-tight", SOFT_TEXT)}>
          <span className="truncate">{main.name || product.brand}</span>{many && <ChevronDown className="h-3 w-3 shrink-0" aria-label="See all sizes" />}
        </button>
        {product.summary && <p className={cn("mt-0.5 line-clamp-1 text-[10.5px] leading-tight", SOFT_TEXT)}>{product.summary}</p>}
        <div className="mt-auto flex items-end justify-between gap-1 pt-1.5">
          <Price compact price={main.price} mrp={main.mrp} />
          {product.inStock || quantity
            ? <Stepper compact label={product.name} quantity={quantity} max={main.maxQuantity} onMore={many ? () => setChoosingAt(conflictSeq) : undefined} onChange={(n) => setQuantity(product._id, main._id, n, product.seller)} />
            : <span className={cn("text-[10px] font-semibold", SOFT_TEXT)}>Out of stock</span>}
        </div>
      </div>
      {choosing && <VariantSheet product={product} onClose={() => setChoosingAt(null)} />}
    </article>
  )
}

export const ProductGrid = ({ products, className }) => (
  <div className={cn("grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-5", className)}>{products.map((p) => <ProductCard key={p._id} product={p} />)}</div>
)
export function ProductRow({ products, autoPlay = false }) {
  const strip = useRef(null)
  const [held, setHeld] = useState(false)
  useEffect(() => {
    if (!autoPlay || held || products.length <= 2) return undefined
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return undefined
    const timer = setInterval(() => {
      const el = strip.current
      if (!el || document.hidden) return
      const maxScroll = el.scrollWidth - el.clientWidth
      if (maxScroll <= 4) return
      const next = el.scrollLeft + 146
      el.scrollTo({ left: next >= maxScroll - 4 ? 0 : next, behavior: "smooth" })
    }, 1600)
    return () => clearInterval(timer)
  }, [autoPlay, held, products.length])

  return (
    <div
      ref={strip}
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onTouchStart={() => setHeld(true)}
      onTouchEnd={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
      className="-mx-4 flex snap-x scroll-pl-4 gap-2.5 overflow-x-auto px-4 pb-1 scrollbar-hide"
    >
      {products.map((p) => <ProductCard key={p._id} product={p} className="w-[136px] shrink-0 snap-start sm:w-[162px]" />)}
    </div>
  )
}
export const GridSkeleton = ({ count = 10 }) => (
  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-5">{Array.from({ length: count }, (_, i) => <Skeleton key={i} className="h-[212px]" />)}</div>
)

/** `on` is the colour the admin put behind the section, if any. */
export const SectionTitle = ({ title, subtitle, to, on }) => (
  <div className="mb-3 flex items-end justify-between gap-4" style={on ? { color: inkOn(on) } : undefined}>
    <div className="min-w-0">
      <h2 className={cn("font-['Inter',sans-serif] text-[20px] sm:text-[22px] font-bold leading-tight tracking-tight", !on && "text-gray-900 dark:text-white")}>{title}</h2>
      {subtitle && <p className={cn("mt-0.5 text-sm", on ? "opacity-75" : SOFT_TEXT)}>{subtitle}</p>}
    </div>
    {to && <Link to={to} className={cn("shrink-0 text-sm font-bold", on ? "underline underline-offset-4" : GOLD_TEXT)}>See all</Link>}
  </div>
)

export function CategoryTile({ category, to }) {
  return (
    <Link to={to} className="group flex min-w-0 flex-col items-center gap-1.5 text-center">
      <span className={cn(CARD, "block aspect-square w-full overflow-hidden rounded-full p-[16%] transition duration-300 group-hover:-translate-y-0.5 group-hover:border-[#D4AF37] group-hover:shadow-md group-active:scale-95 dark:bg-white")}>
        <Picture src={category.image || category.icon} alt="" className="h-full w-full" />
      </span>
      <span className="line-clamp-2 text-[11px] font-semibold leading-tight text-gray-800 dark:text-gray-200 sm:text-xs">{category.name}</span>
    </Link>
  )
}
