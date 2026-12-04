import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { getPublicLandingSettings } from "@food/api"
import { readStoredZoneContext } from "@food/utils/locationPersistence"
import { getMediaUrl, isVideoUrl, withDefaultHeroImage } from "@/shared/utils/media"

/**
 * The home page's hero slider (admin's fest videos/images, or the default food photo) as a
 * compact card, for pages such as Search. Same timing as Home: images 2.5s, videos play to the
 * end (capped at 15s).
 */
export default function HeroMediaStrip({ className = "" }) {
  const [media, setMedia] = useState([])
  const [index, setIndex] = useState(0)
  const videoRefs = useRef([])

  useEffect(() => {
    let cancelled = false
    const zoneId = readStoredZoneContext()?.zoneId || null
    getPublicLandingSettings(zoneId)
      .then((settings) => {
        if (cancelled) return
        const images = Array.isArray(settings?.festBannerImages) ? settings.festBannerImages : []
        setMedia(withDefaultHeroImage(images))
      })
      .catch(() => {
        if (!cancelled) setMedia(withDefaultHeroImage([]))
      })
    return () => { cancelled = true }
  }, [])

  const items = useMemo(() => media.filter(Boolean), [media])
  const active = items.length ? index % items.length : 0
  const activeIsVideo = isVideoUrl(items[active])
  const advance = useCallback(() => {
    setIndex((prev) => (prev + 1) % Math.max(items.length, 1))
  }, [items.length])

  useEffect(() => {
    if (items.length <= 1) return
    const timer = setTimeout(advance, activeIsVideo ? 15000 : 2500)
    return () => clearTimeout(timer)
  }, [active, activeIsVideo, items.length, advance])

  useEffect(() => {
    videoRefs.current.forEach((video, i) => {
      if (!video) return
      if (i === active) {
        try { video.currentTime = 0 } catch { /* not loaded yet */ }
        video.play?.().catch(() => {})
      } else {
        video.pause?.()
      }
    })
  }, [active, items])

  if (!items.length) return null

  return (
    <div className={`relative overflow-hidden rounded-[24px] bg-[#0B0B0B] shadow-[0_14px_34px_-18px_rgba(140,105,20,0.8)] aspect-[16/9] md:aspect-[21/7] ${className}`}>
      {items.map((item, i) => {
        const url = getMediaUrl(item)
        const style = { opacity: i === active ? 1 : 0, zIndex: i === active ? 2 : 1 }
        const cls = "absolute inset-0 w-full h-full object-cover transition-opacity duration-500 ease-in-out"
        return isVideoUrl(item) ? (
          <video
            key={`strip-${i}-${url}`}
            ref={(el) => { videoRefs.current[i] = el }}
            src={url}
            className={cls}
            style={style}
            autoPlay={i === active}
            loop={items.length === 1}
            onEnded={i === active ? advance : undefined}
            muted
            playsInline
            preload={i === active ? "auto" : "metadata"}
          />
        ) : (
          <img
            key={`strip-${i}-${url}`}
            src={url}
            alt=""
            className={cls}
            style={style}
            loading={i === 0 ? "eager" : "lazy"}
            draggable={false}
          />
        )
      })}
      <div className="absolute inset-0 z-[3] bg-[linear-gradient(180deg,rgba(11,11,11,0.05)_40%,rgba(11,11,11,0.65)_100%)]" />
      <div className="absolute left-4 bottom-3 z-[4] flex flex-col gap-0.5">
        <img src="/brand/swaadexpress-wordmark.png" alt="" className="h-6 w-auto self-start drop-shadow-[0_4px_18px_rgba(0,0,0,0.6)]" draggable={false} />
        <span className="text-[16px] leading-tight font-extrabold text-white drop-shadow-[0_2px_14px_rgba(0,0,0,0.6)]">Taste, delivered with care</span>
      </div>
      {items.length > 1 && (
        <div className="absolute right-3 bottom-3 z-[4] flex gap-1">
          {items.map((_, i) => (
            <span key={i} className={`h-1.5 rounded-full transition-all ${i === active ? "w-4 bg-[#D4AF37]" : "w-1.5 bg-white/60"}`} />
          ))}
        </div>
      )}
    </div>
  )
}
