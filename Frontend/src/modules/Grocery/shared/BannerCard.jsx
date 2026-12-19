import { ChevronRight } from "lucide-react"
import { cn } from "@food/utils/utils"
import { getMediaUrl } from "@/shared/utils/media.js"
import { inkOn } from "./banner"

/**
 * One banner as customers see it. The admin's preview uses it too, so both always match:
 * sizes follow the width of the banner itself, not of the screen.
 */
export default function BannerCard(props) {
  return <span className="@container block w-full"><Picture {...props} /></span>
}

function Picture({ banner, big = false, eager = false }) {
  const { style, image, title, subtitle, buttonText, backgroundColor } = banner
  const button = (light) => buttonText && (
    <span className={cn("mt-2.5 inline-flex w-fit max-w-full items-center gap-0.5 rounded-full px-3.5 py-1.5 text-xs font-extrabold", light ? "bg-white text-[#17130B]" : "bg-[#17130B] text-[#F3D27A]")}><span className="truncate">{buttonText}</span><ChevronRight className="h-3.5 w-3.5 shrink-0" /></span>
  )
  const shape = cn("relative block w-full overflow-hidden rounded-2xl", big ? "aspect-[2/1] @xl:aspect-[16/6]" : "aspect-[2/1]")
  if (style === "card") {
    const ink = inkOn(backgroundColor)
    const dark = ink === "#FFFFFF" // white words: they must stay clear of the white disc
    return (
      <span className={cn(shape, !backgroundColor && "bg-gold-gradient")} style={{ color: ink, ...(backgroundColor ? { backgroundColor } : {}) }}>
        <span className={cn("absolute inset-y-0 left-0 z-10 flex flex-col justify-center p-4 @xl:p-7", dark ? "w-[54%]" : "w-[58%]")}>
          <span className={cn("line-clamp-2 font-extrabold leading-tight", big ? "text-xl @xl:text-4xl" : "text-base @xl:text-lg")}>{title}</span>
          {subtitle && <span className={cn("mt-1 line-clamp-2 opacity-80", big ? "text-xs @xl:text-base" : "text-[11px] @xl:text-xs")}>{subtitle}</span>}
          {button(dark)}
        </span>
        <span aria-hidden className={cn("absolute top-1/2 aspect-square h-[125%] -translate-y-1/2 rounded-full", dark ? "-right-[16%] bg-white" : "-right-[8%] bg-white/45", dark && big && "@xl:-right-[1.5%]")} />
        {image && <img src={getMediaUrl(image)} alt="" loading={eager ? "eager" : "lazy"} className="banner-picture absolute right-[4%] top-1/2 h-[80%] w-[36%] -translate-y-1/2 object-contain mix-blend-multiply" />}
      </span>
    )
  }
  return (
    <span className={cn(shape, "bg-[#F6F1E4] dark:bg-[#1F1A10]")}>
      {image && <img src={getMediaUrl(image)} alt={title} loading={eager ? "eager" : "lazy"} className="absolute inset-0 h-full w-full object-cover" />}
      {(title || subtitle || buttonText) && (
        <span className="absolute inset-x-0 bottom-0 flex flex-col bg-gradient-to-t from-black/80 to-transparent p-4 pt-12 text-white">
          <span className={cn("line-clamp-2 font-extrabold leading-tight", big ? "text-lg @xl:text-3xl" : "text-base")}>{title}</span>
          {subtitle && <span className="line-clamp-2 text-xs text-white/85">{subtitle}</span>}
          {button(true)}
        </span>
      )}
    </span>
  )
}
