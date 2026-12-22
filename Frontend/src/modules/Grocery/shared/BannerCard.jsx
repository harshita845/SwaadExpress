import { ChevronRight } from "lucide-react"
import { cn } from "@food/utils/utils"
import { getMediaUrl } from "@/shared/utils/media.js"
import { inkOn } from "./banner"

/**
 * One banner as customers see it (shared by User Home and Admin preview).
 */
export default function BannerCard(props) {
  return <span className="@container block w-full"><Picture {...props} /></span>
}

function Picture({ banner, big = false, eager = false }) {
  const { style, image, title, subtitle, buttonText, backgroundColor } = banner
  const button = () => buttonText && (
    <span className="mt-3 inline-flex w-fit max-w-full items-center gap-0.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-extrabold text-[#17130B] shadow-[0_2px_8px_-2px_rgba(23,19,11,0.16)]"><span className="truncate">{buttonText}</span><ChevronRight className="h-3.5 w-3.5 shrink-0" /></span>
  )
  const shape = cn("relative block w-full overflow-hidden rounded-2xl", big ? "aspect-[2/1] @xl:aspect-[16/6]" : "aspect-[2/1]")
  if (style === "card") {
    const ink = inkOn(backgroundColor)
    const dark = ink === "#FFFFFF"
    return (
      <span className={cn(shape, !backgroundColor && "bg-gold-gradient")} style={{ color: ink, ...(backgroundColor ? { backgroundColor } : {}) }}>
        <span aria-hidden className={cn("pointer-events-none absolute -right-[10%] top-1/2 -translate-y-1/2 aspect-square h-[148%] rounded-full", dark ? "bg-white/10" : "bg-white/35")} />
        <span className="relative z-10 flex h-full w-[56%] flex-col justify-center p-4 @xl:p-9">
          <span className={cn("line-clamp-2 font-extrabold leading-tight", big ? "text-xl @xl:text-4xl" : "text-base @xl:text-lg")}>{title}</span>
          {subtitle && <span className={cn("mt-1 line-clamp-2 font-medium", dark ? "text-[#F3D27A]" : "opacity-80", big ? "text-xs @xl:text-base" : "text-[11px] @xl:text-xs")}>{subtitle}</span>}
          {button()}
        </span>
        {image && (
          <img
            src={getMediaUrl(image)}
            alt=""
            loading={eager ? "eager" : "lazy"}
            decoding="async"
            fetchPriority={eager ? "high" : "auto"}
            className={cn("pointer-events-none absolute right-[5%] top-1/2 z-10 h-[78%] w-[36%] -translate-y-1/2 object-contain", !dark && "mix-blend-multiply")}
          />
        )}
      </span>
    )
  }
  return (
    <span className={cn(shape, "bg-[#F6F1E4] dark:bg-[#1F1A10]")}>
      {image && <img src={getMediaUrl(image)} alt={title} loading={eager ? "eager" : "lazy"} decoding="async" fetchPriority={eager ? "high" : "auto"} className="absolute inset-0 h-full w-full object-cover" />}
      {(title || subtitle || buttonText) && (
        <span className="absolute inset-x-0 bottom-0 flex flex-col bg-gradient-to-t from-black/80 to-transparent p-4 pt-12 text-white">
          <span className={cn("line-clamp-2 font-extrabold leading-tight", big ? "text-lg @xl:text-3xl" : "text-base")}>{title}</span>
          {subtitle && <span className="line-clamp-2 text-xs text-white/85">{subtitle}</span>}
          {button()}
        </span>
      )}
    </span>
  )
}
