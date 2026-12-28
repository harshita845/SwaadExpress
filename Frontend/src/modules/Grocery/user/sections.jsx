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
    if (item) el.scrollTo({ left: item.offsetLeft - (el.clientWidth - item.clientWidth) / 2, behavior: "smooth" })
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
    const delay = Math.min(autoplaySeconds, 2) * 1000
    const timer = setInterval(() => { if (!document.hidden) show((at + 1) % banners.length) }, delay)
    return () => clearInterval(timer)
  }, [many, held, autoplaySeconds, at, banners.length])

  return (
    <div onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)} onTouchStart={() => setHeld(true)} onTouchEnd={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}>
      <div ref={strip} onScroll={onScroll} className="relative -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 scrollbar-hide md:-mx-6 md:px-6">
        {banners.map((banner, i) => (
          <MaybeLink key={banner._id || i} to={bannerLink(banner)} className={cn("block shrink-0 snap-center rounded-2xl", hero ? (many ? "w-full md:w-[70%]" : "w-full") : "w-[82%] sm:w-[44%] lg:w-[32%]")}>
            <BannerCard banner={banner} big={hero} eager={hero && i === 0} active={i === at} />
          </MaybeLink>
        ))}
      </div>
      {many && (
        <div className="mt-2 flex justify-center">
          {banners.map((b, i) => (
            <button key={b._id || i} type="button" aria-label={`Show banner ${i + 1} of ${banners.length}`} aria-current={i === at} onClick={() => show(i)} className="px-1 py-1.5">
              <span className={cn("block h-1.5 rounded-full", i === at ? "w-6 bg-[#B8902A]" : "w-1.5 bg-[#D9CDAE] dark:bg-[#3A3222]")} />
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
      <Megaphone className={cn("h-5 w-5 shrink-0", backgroundColor ? "" : GOLD_TEXT)} /><span>{line}</span>
    </p>
  )
}

const couponStub = (c) => (c.type === "free_delivery" ? ["FREE", "DELIVERY"] : c.type === "percent" ? [`${c.value}%`, "OFF"] : [money(c.value), "OFF"])

function Coupons({ coupons }) {
  const { coupon, setCoupon } = useStore()
  const pick = (code) => {
    setCoupon(code)
    navigator.clipboard?.writeText(code).catch(() => {})
    toast.success(`${code} will be used in your cart`)
  }
  return (
    <div className="-mx-4 flex snap-x scroll-pl-4 gap-2.5 sm:gap-3 overflow-x-auto px-4 py-1 scrollbar-hide">
      {coupons.map((c, i) => {
        const worth = offerText(c, money)
        const [top, bottom] = couponStub(c)
        const on = coupon === c.code
        return (
          <button
            key={c.code}
            type="button"
            onClick={() => pick(c.code)}
            aria-pressed={on}
            className={cn(
              CARD,
              "group relative flex w-[252px] sm:w-[276px] shrink-0 snap-start items-stretch overflow-hidden text-left transition duration-200 hover:-translate-y-0.5 hover:shadow-md active:scale-[0.97]",
              on ? "border-[#B8902A] ring-2 ring-[#D4AF37]/30" : "hover:border-[#D4AF37]/70",
            )}
          >
            <span aria-hidden className="pointer-events-none absolute -top-2 left-[58px] sm:left-[68px] z-10 h-4 w-4 rounded-full border border-[#ECE5D3] bg-[#FAF8F3] dark:border-[#2A2418] dark:bg-[#0a0a0a]" />
            <span aria-hidden className="pointer-events-none absolute -bottom-2 left-[58px] sm:left-[68px] z-10 h-4 w-4 rounded-full border border-[#ECE5D3] bg-[#FAF8F3] dark:border-[#2A2418] dark:bg-[#0a0a0a]" />
            <span style={{ "--sheen-delay": `${(i % 5) * 0.5}s` }} className="grocery-brand-tile flex w-[66px] sm:w-[76px] shrink-0 flex-col items-center justify-center bg-gold-gradient px-1.5 py-2.5 text-center text-[#17130B]">
              <span className="text-[14px] sm:text-[15px] font-black leading-none">{top}</span>
              <span className="mt-1 text-[8px] sm:text-[9px] font-extrabold tracking-widest opacity-80">{bottom}</span>
            </span>
            <span className="flex min-w-0 flex-1 flex-col justify-between border-l-2 border-dashed border-[#E6D6A6] p-2.5 sm:p-3 dark:border-[#3A3222]">
              <div className="min-w-0">
                <span className="block truncate text-[12.5px] sm:text-[13px] font-extrabold text-gray-900 dark:text-white">{c.title || worth}</span>
                <span className={cn("mt-0.5 line-clamp-2 block text-[10.5px] sm:text-[11px] leading-snug", SOFT_TEXT)}>{[c.title && worth, c.minOrder > 0 && `on orders above ${money(c.minOrder)}`, c.firstOrderOnly && "first order only", `until ${formatDate(c.endsAt)}`].filter(Boolean).join(", ")}</span>
              </div>
              <span className="mt-2 flex items-center justify-between gap-2">
                <span className={cn("inline-flex min-w-0 items-center gap-1 rounded-md border border-dashed border-[#B8902A]/60 bg-[#FBF7EB] px-1.5 py-0.5 text-[10.5px] font-extrabold tracking-wider dark:bg-[#8C6914]/20", GOLD_TEXT)}>
                  <span className="truncate">{c.code}</span>{on ? <Check className="h-3 w-3 shrink-0" /> : <Copy className="h-3 w-3 shrink-0" />}
                </span>
                <span className={cn("shrink-0 whitespace-nowrap text-[10px] font-extrabold uppercase tracking-wide", on ? "text-[#067647] dark:text-[#48c479]" : GOLD_TEXT)}>
                  {on ? "Applied ✓" : "Apply"}
                </span>
              </span>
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
  <div className="overflow-hidden rounded-2xl sm:rounded-3xl border border-[#E6D5A3] bg-gradient-to-br from-[#FFFDF8] via-[#FAF3E0] to-[#F4E9C9] p-3.5 sm:p-4 text-gray-900 shadow-sm dark:border-[#3A301C] dark:from-[#1C1810] dark:via-[#16130C] dark:to-[#110F0A] dark:text-white">
    {campaign.bannerImage && <Link to={listLink({ campaignId: campaign._id, title: campaign.name })}><Picture width={800} src={campaign.bannerImage} alt={campaign.name} fit="object-cover" className="mb-3 aspect-[16/6] w-full rounded-xl sm:rounded-2xl" /></Link>}
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <div className="min-w-0 flex-1"><h2 className="truncate text-base sm:text-lg font-extrabold leading-tight">{campaign.name}</h2><p className={cn("line-clamp-1 text-xs font-medium", SOFT_TEXT)}>{campaign.description || offerText(campaign, money)}</p></div>
      <Countdown endsAt={campaign.endsAt} onEnd={onEnd} />
    </div>
    <ProductRow products={campaign.products} autoPlay />
    <Link to={listLink({ campaignId: campaign._id, title: campaign.name })} className={cn("mt-2.5 inline-block text-xs sm:text-sm font-extrabold underline underline-offset-4", GOLD_TEXT)}>See all</Link>
  </div>
)

function CampaignCarousel({ campaigns, onEnd }) {
  const strip = useRef(null)
  const [at, setAt] = useState(0)
  const [held, setHeld] = useState(false)
  const many = campaigns.length > 1

  const show = (i) => {
    const el = strip.current
    const item = el?.children[i]
    if (item) el.scrollTo({ left: item.offsetLeft - (el.clientWidth - item.clientWidth) / 2, behavior: "smooth" })
  }
  const onScroll = () => {
    const el = strip.current
    if (!el) return
    const middle = el.scrollLeft + el.clientWidth / 2
    const gaps = [...el.children].map((c) => Math.abs(c.offsetLeft + c.clientWidth / 2 - middle))
    setAt(gaps.indexOf(Math.min(...gaps)))
  }
  useEffect(() => {
    if (!many || held || stillPlease()) return undefined
    const timer = setInterval(() => { if (!document.hidden) show((at + 1) % campaigns.length) }, 1800)
    return () => clearInterval(timer)
  }, [many, held, at, campaigns.length])

  if (!many) return <Campaign campaign={campaigns[0]} onEnd={onEnd} />
  return (
    <div onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)} onTouchStart={() => setHeld(true)} onTouchEnd={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}>
      <div ref={strip} onScroll={onScroll} className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 scrollbar-hide md:mx-0 md:px-0">
        {campaigns.map((c) => (
          <div key={c._id} className="w-full shrink-0 snap-center md:w-[calc(50%-6px)]">
            <Campaign campaign={c} onEnd={onEnd} />
          </div>
        ))}
      </div>
      <div className="mt-2 flex justify-center gap-1.5">
        {campaigns.map((c, i) => (
          <button key={c._id} type="button" aria-label={`Show campaign ${i + 1}`} aria-current={i === at} onClick={() => show(i)} className="px-0.5 py-1">
            <span className={cn("block h-1.5 rounded-full transition-all", i === at ? "w-5 bg-[#B8902A]" : "w-1.5 bg-[#D9CDAE] dark:bg-[#3A3222]")} />
          </button>
        ))}
      </div>
    </div>
  )
}

const Brands = ({ brands, grid }) => (
  <div className={cn("gap-2.5 sm:gap-3", grid ? "grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-8" : "-mx-4 flex overflow-x-auto px-4 pb-1 pt-1 scrollbar-hide [&>*]:w-[72px] [&>*]:shrink-0 sm:[&>*]:w-[84px]")}>
    {brands.map((b, i) => (
      <Link key={b._id} to={listLink({ brand: b.name })} className="group flex min-w-0 flex-col items-center gap-1.5 text-center active:scale-95 transition-transform">
        <span
          style={{ "--sheen-delay": `${(i % 6) * 0.45}s` }}
          className="grocery-brand-tile block aspect-square w-full rounded-2xl border border-[#ECE5D3] bg-gradient-to-b from-white to-[#FBF5E4] p-2 shadow-[0_2px_8px_-4px_rgba(23,19,11,0.14)] dark:border-[#2A2418] dark:from-[#1E1A12] dark:to-[#151310]"
        >
          <Picture src={b.image} alt="" className="h-full w-full transition-transform duration-300 group-hover:-rotate-3 group-hover:scale-110" />
        </span>
        <span className="line-clamp-1 w-full text-[11px] font-semibold text-gray-800 group-hover:text-[#8C6914] dark:text-gray-200 dark:group-hover:text-[#F3D27A]">{b.name}</span>
      </Link>
    ))}
  </div>
)

const ShopCard = ({ shop }) => (
  <Link to={shopLink(shop)} className={cn(CARD, "lift-on-hover w-60 shrink-0 snap-start overflow-hidden")}>
    <Picture width={400} src={shop.coverImage || shop.logo} alt="" fit="object-cover" className="h-28 w-full" />
    <span className="block p-3">
      <span className="flex items-center justify-between gap-2"><span className="truncate text-sm font-bold">{shop.shopName}</span><Rating value={shop.ratingAverage} /></span>
      <span className={cn("mt-0.5 block truncate text-xs", SOFT_TEXT)}>{[shop.locality || shop.city, shop.distanceKm !== null && `${shop.distanceKm} km`].filter(Boolean).join(" · ")}</span>
    </span>
  </Link>
)

function Reveal({ children, className, style }) {
  return <section className={className} style={style}>{children}</section>
}

function Again({ section }) {
  const { place, signedIn, activeStore } = useStore()
  const { data } = useQuery(async () => (signedIn ? userApi.get("/again", { ...(place || {}), sellerId: activeStore?.sellerId }) : []), [signedIn, place, activeStore?.sellerId])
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
  campaign: (s, reload) => <CampaignCarousel campaigns={s.campaigns} onEnd={reload} />,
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
    {s.image && <Picture width={800} src={s.image} alt={s.title} fit="object-cover" className="mb-3 aspect-[16/6] w-full rounded-2xl" />}
    {s.products?.length > 0 && (s.layout === "grid" ? <ProductGrid products={s.products} /> : <ProductRow products={s.products} />)}
  </>
)

/** One block of the home page, exactly as the admin set it up. */
export default function Section({ section, reload }) {
  if (section.type === "again") return <Again section={section} />
  return <Frame section={section}>{(BODY[section.type] || products)(section, reload)}</Frame>
}
