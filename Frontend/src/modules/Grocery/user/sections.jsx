import { useEffect, useRef, useState } from "react"
import { Link } from "react-router-dom"
import { toast } from "sonner"
import { Check, Copy, Megaphone, TicketPercent, Timer } from "lucide-react"
import { cn } from "@food/utils/utils"
import BannerCard from "../shared/BannerCard"
import { inkOn, offerText } from "../shared/banner"
import { useQuery } from "../shared/hooks"
import { formatDate, money } from "../shared/format"
import { userApi } from "./api"
import { bannerLink, categoryLink, listLink, shopLink } from "./links"
import { useStore } from "./store"
import { CARD, CategoryTile, GOLD_TEXT, Picture, ProductGrid, ProductRow, Rating, SectionTitle, SOFT_TEXT } from "./ui"

const stillPlease = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches

function MaybeLink({ to, children, ...props }) {
  if (!to) return <div {...props}>{children}</div>
  if (/^https?:/i.test(to)) return <a href={to} target="_blank" rel="noreferrer" {...props}>{children}</a>
  return <Link to={to} {...props}>{children}</Link>
}

/** Banners that slide by themselves. Touching, hovering or tabbing into them stops the sliding. */
function Banners({ section }) {
  const { banners, autoplaySeconds } = section
  const hero = section.type === "hero"
  const strip = useRef(null)
  const [at, setAt] = useState(0)
  const [held, setHeld] = useState(false)
  const many = banners.length > 1

  const show = (i) => {
    const el = strip.current
    const item = el?.children[i]
    if (item) el.scrollTo({ left: item.offsetLeft - (el.clientWidth - item.clientWidth) / 2, behavior: stillPlease() ? "auto" : "smooth" })
  }
  const onScroll = () => {
    const el = strip.current
    if (!el) return
    const middle = el.scrollLeft + el.clientWidth / 2
    const gaps = [...el.children].map((c) => Math.abs(c.offsetLeft + c.clientWidth / 2 - middle))
    setAt(gaps.indexOf(Math.min(...gaps)))
  }
  useEffect(() => {
    if (!many || held || !autoplaySeconds || stillPlease()) return undefined
    // Starts again after every slide, so one the customer moved by hand also stays its full time.
    const timer = setInterval(() => { if (!document.hidden) show((at + 1) % banners.length) }, autoplaySeconds * 1000)
    return () => clearInterval(timer)
  }, [many, held, autoplaySeconds, at, banners.length])

  return (
    <div onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)} onTouchStart={() => setHeld(true)} onTouchEnd={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}>
      <div ref={strip} onScroll={onScroll} className="relative -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 scrollbar-hide md:-mx-6 md:px-6">
        {banners.map((banner, i) => (
          <MaybeLink key={banner._id || i} to={bannerLink(banner)} className={cn("block shrink-0 snap-center rounded-2xl transition duration-500", hero ? (many ? "w-[92%] md:w-[70%]" : "w-full") : "w-[78%] sm:w-[44%] lg:w-[32%]", hero && many && i !== at && "scale-[0.96] opacity-80")}>
            <BannerCard banner={banner} big={hero} eager={hero && i === 0} />
          </MaybeLink>
        ))}
      </div>
      {many && (
        <div className="mt-2.5 flex justify-center">
          {banners.map((b, i) => (
            <button key={b._id || i} type="button" aria-label={`Show banner ${i + 1} of ${banners.length}`} aria-current={i === at} onClick={() => show(i)} className="px-1 py-1.5">
              <span className={cn("block h-1.5 rounded-full transition-all duration-300", i === at ? "w-6 bg-[#B8902A]" : "w-1.5 bg-[#D9CDAE] dark:bg-[#3A3222]")} />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/** Lines that take turns. */
export function useTurns(list, seconds = 3) {
  const [turn, setTurn] = useState(0)
  const n = list?.length || 0
  useEffect(() => {
    if (n < 2) return undefined
    const timer = setInterval(() => { if (!document.hidden) setTurn((i) => i + 1) }, seconds * 1000)
    return () => clearInterval(timer)
  }, [n, seconds])
  return n ? list[turn % n] : ""
}

function Notice({ messages, backgroundColor }) {
  const line = useTurns(messages, 4)
  return (
    <p className={cn("flex items-center gap-2.5 text-[13px] font-bold", !backgroundColor && "rounded-2xl border border-[#E6D39B] bg-[#FBF3DA] px-4 py-3 dark:border-[#3A3222] dark:bg-[#1F1A10]")}>
      <Megaphone className={cn("h-5 w-5 shrink-0", backgroundColor ? "" : GOLD_TEXT)} /><span key={line} className="animate-rise-in">{line}</span>
    </p>
  )
}

function Coupons({ coupons }) {
  const { coupon, setCoupon } = useStore()
  const pick = (code) => {
    setCoupon(code)
    navigator.clipboard?.writeText(code).catch(() => {})
    toast.success(`${code} will be used in your cart`)
  }
  return (
    <div className="-mx-4 flex snap-x scroll-pl-4 gap-3 overflow-x-auto px-4 pb-1 scrollbar-hide">
      {coupons.map((c) => {
        const worth = offerText(c, money)
        const on = coupon === c.code
        return (
          <button key={c.code} type="button" onClick={() => pick(c.code)} aria-pressed={on} className={cn(CARD, "group relative flex w-[270px] shrink-0 snap-start items-stretch overflow-hidden text-left", on && "border-[#B8902A]")}>
            <span className="flex w-14 shrink-0 items-center justify-center bg-gold-gradient text-[#17130B]"><TicketPercent className="h-6 w-6 transition group-hover:rotate-12" /></span>
            <span className="min-w-0 flex-1 border-l-2 border-dashed border-[#ECE5D3] p-3 dark:border-[#2A2418]">
              <span className="block truncate text-sm font-extrabold">{c.title || worth}</span>
              <span className={cn("line-clamp-2 block text-[11px]", SOFT_TEXT)}>{[c.title && worth, c.minOrder > 0 && `on orders above ${money(c.minOrder)}`, c.firstOrderOnly && "first order only", `until ${formatDate(c.endsAt)}`].filter(Boolean).join(", ")}</span>
              <span className={cn("mt-1.5 flex items-center gap-1.5 text-xs font-extrabold tracking-wider", GOLD_TEXT)}>{c.code}{on ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}</span>
            </span>
          </button>
        )
      })}
    </div>
  )
}

function Countdown({ endsAt, onEnd }) {
  const [left, setLeft] = useState(() => Math.max(0, new Date(endsAt) - Date.now()))
  const ended = useRef(onEnd)
  useEffect(() => { ended.current = onEnd })
  useEffect(() => {
    const timer = setInterval(() => {
      const next = Math.max(0, new Date(endsAt) - Date.now())
      setLeft(next)
      if (!next) { clearInterval(timer); ended.current?.() }
    }, 1000)
    return () => clearInterval(timer)
  }, [endsAt])
  const s = Math.floor(left / 1000)
  const parts = [[Math.floor(s / 86400), "d"], [Math.floor(s / 3600) % 24, "h"], [Math.floor(s / 60) % 60, "m"], [s % 60, "s"]].filter(([n, unit]) => unit !== "d" || n > 0)
  return (
    <span role="timer" aria-label="Time left" className="flex items-center gap-1 text-xs font-extrabold tabular-nums">
      <Timer className="h-4 w-4" />
      {parts.map(([n, unit]) => <span key={unit} className="rounded-md bg-[#17130B] px-1.5 py-1 text-[#F3D27A]">{String(n).padStart(2, "0")}{unit}</span>)}
    </span>
  )
}

const Campaign = ({ campaign, onEnd }) => (
  <div className="overflow-hidden rounded-3xl bg-gold-gradient p-4 text-[#17130B]">
    {campaign.bannerImage && <Link to={listLink({ campaignId: campaign._id, title: campaign.name })}><Picture src={campaign.bannerImage} alt={campaign.name} fit="object-cover" className="mb-3 aspect-[16/6] w-full rounded-2xl" /></Link>}
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <div className="min-w-0"><h2 className="text-lg font-extrabold leading-tight">{campaign.name}</h2><p className="text-xs font-semibold opacity-80">{campaign.description || offerText(campaign, money)}</p></div>
      <Countdown endsAt={campaign.endsAt} onEnd={onEnd} />
    </div>
    <ProductRow products={campaign.products} />
    <Link to={listLink({ campaignId: campaign._id, title: campaign.name })} className="mt-3 inline-block text-sm font-extrabold underline underline-offset-4">See all</Link>
  </div>
)

const Brands = ({ brands, grid }) => (
  <div className={cn("gap-3", grid ? "grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-8" : "-mx-4 flex overflow-x-auto px-4 pb-1 scrollbar-hide [&>*]:w-20 [&>*]:shrink-0 sm:[&>*]:w-24")}>
    {brands.map((b) => (
      <Link key={b._id} to={listLink({ brand: b.name })} className="group flex min-w-0 flex-col items-center gap-1.5 text-center">
        <Picture src={b.image} alt="" className="aspect-square w-full rounded-full border border-[#ECE5D3] bg-white p-3 transition group-hover:-translate-y-0.5 group-hover:border-[#D4AF37] group-hover:shadow-md dark:border-[#2A2418]" />
        <span className="line-clamp-1 text-[11px] font-semibold sm:text-xs">{b.name}</span>
      </Link>
    ))}
  </div>
)

const ShopCard = ({ shop }) => (
  <Link to={shopLink(shop)} className={cn(CARD, "lift-on-hover w-60 shrink-0 snap-start overflow-hidden")}>
    <Picture src={shop.coverImage || shop.logo} alt="" fit="object-cover" className="h-28 w-full" />
    <span className="block p-3">
      <span className="flex items-center justify-between gap-2"><span className="truncate text-sm font-bold">{shop.shopName}</span><Rating value={shop.ratingAverage} /></span>
      <span className={cn("mt-0.5 block truncate text-xs", SOFT_TEXT)}>{[shop.locality || shop.city, shop.distanceKm !== null && `${shop.distanceKm} km`].filter(Boolean).join(" · ")}</span>
    </span>
  </Link>
)

/** Rises into view the first time it is scrolled to. */
function Reveal({ children, className, style }) {
  const box = useRef(null)
  const [seen, setSeen] = useState(() => typeof IntersectionObserver === "undefined")
  useEffect(() => {
    if (seen) return undefined
    const watch = new IntersectionObserver(([e]) => { if (e.isIntersecting) setSeen(true) }, { rootMargin: "0px 0px -40px 0px" })
    watch.observe(box.current)
    return () => watch.disconnect()
  }, [seen])
  return <section ref={box} className={cn(className, seen ? "animate-rise-in" : "opacity-0")} style={style}>{children}</section>
}

function Again({ section }) {
  const { place, signedIn } = useStore()
  const { data } = useQuery(async () => (signedIn ? userApi.get("/again", place || {}) : []), [signedIn, place])
  return data?.length ? <Frame section={section}>{section.layout === "grid" ? <ProductGrid products={data} /> : <ProductRow products={data} />}</Frame> : null
}

function Frame({ section: { type, title, subtitle, backgroundColor, more }, children }) {
  const colour = backgroundColor || (type === "offer" ? "#F6EDCF" : "")
  return (
    <Reveal className={cn(colour && "overflow-hidden rounded-3xl p-4")} style={colour ? { background: colour, color: type === "notice" ? inkOn(colour) : undefined } : undefined}>
      {title && <SectionTitle title={title} subtitle={subtitle} to={more ? listLink(more) : undefined} on={colour} />}
      {children}
    </Reveal>
  )
}

const BODY = {
  hero: (s) => <Banners section={s} />,
  banners: (s) => <Banners section={s} />,
  notice: (s) => <Notice {...s} />,
  coupons: (s) => <Coupons coupons={s.coupons} />,
  campaign: (s, reload) => <div className="space-y-4">{s.campaigns.map((c) => <Campaign key={c._id} campaign={c} onEnd={reload} />)}</div>,
  brands: (s) => <Brands brands={s.brands} grid={s.layout === "grid"} />,
  sellers: (s) => <div className="-mx-4 flex snap-x scroll-pl-4 gap-3 overflow-x-auto px-4 pb-1 scrollbar-hide">{s.sellers.map((x) => <ShopCard key={x._id} shop={x} />)}</div>,
  categories: (s) => (
    <div style={{ "--cols": s.columns }} className={cn("gap-3", s.layout === "grid" ? "grid grid-cols-[repeat(var(--cols),minmax(0,1fr))] sm:grid-cols-6 lg:grid-cols-8" : "-mx-4 flex snap-x scroll-pl-4 overflow-x-auto px-4 pb-1 pt-0.5 scrollbar-hide [&>*]:w-20 [&>*]:shrink-0 [&>*]:snap-start sm:[&>*]:w-28")}>
      {s.categories.map((c) => <CategoryTile key={c._id} category={c} to={categoryLink(c)} />)}
    </div>
  ),
}
const products = (s) => (
  <>
    {s.image && <Picture src={s.image} alt={s.title} fit="object-cover" className="mb-3 aspect-[16/6] w-full rounded-2xl" />}
    {s.products?.length > 0 && (s.layout === "grid" ? <ProductGrid products={s.products} /> : <ProductRow products={s.products} />)}
  </>
)

/** One block of the home page, exactly as the admin set it up. */
export default function Section({ section, reload }) {
  if (section.type === "again") return <Again section={section} />
  return <Frame section={section}>{(BODY[section.type] || products)(section, reload)}</Frame>
}
