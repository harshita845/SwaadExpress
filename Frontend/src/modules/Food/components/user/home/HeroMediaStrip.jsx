import { useEffect, useRef, useState } from "react"
import { getPublicLandingSettings } from "@food/api"
import HeroSlides from "@food/components/user/home/HeroSlides"
import { useHeroSlides } from "@food/hooks/useHeroSlides"
import { readStoredZoneContext } from "@food/utils/locationPersistence"
import { withDefaultHeroImage } from "@/shared/utils/media"

/**
 * The home page's hero slider (admin's fest videos/images, or the default food photo) as a
 * compact card, for pages such as Search. Same slides and timing as Home. It starts with the
 * default photo, so nothing below it moves later.
 */
export default function HeroMediaStrip({ className = "" }) {
  const [media, setMedia] = useState(() => withDefaultHeroImage([]))
  const box = useRef(null)
  const slides = useHeroSlides(media, box)

  useEffect(() => {
    let cancelled = false
    const zoneId = readStoredZoneContext()?.zoneId || null
    getPublicLandingSettings(zoneId)
      .then((settings) => {
        if (cancelled) return
        const images = Array.isArray(settings?.festBannerImages) ? settings.festBannerImages : []
        setMedia(withDefaultHeroImage(images))
      })
      .catch(() => {})
    return () => { cancelled = true }
  }, [])

  return (
    <div ref={box} className={`relative overflow-hidden rounded-[24px] bg-[#0B0B0B] shadow-[0_14px_34px_-18px_rgba(140,105,20,0.8)] aspect-[16/9] md:aspect-[21/7] ${className}`}>
      <HeroSlides media={media} slides={slides} />
      <div className="absolute inset-0 z-[3] bg-[linear-gradient(180deg,rgba(11,11,11,0.05)_40%,rgba(11,11,11,0.65)_100%)]" />
      <div className="absolute left-4 bottom-3 z-[4] flex flex-col gap-0.5">
        <img src="/brand/swaadexpress-wordmark.png" alt="" className="h-6 w-auto self-start drop-shadow-[0_4px_18px_rgba(0,0,0,0.6)]" draggable={false} />
        <span className="text-[16px] leading-tight font-extrabold text-white drop-shadow-[0_2px_14px_rgba(0,0,0,0.6)]">Taste, delivered with care</span>
      </div>
      {media.length > 1 && (
        <div className="absolute right-3 bottom-3 z-[4] flex gap-1">
          {media.map((_, i) => (
            <span key={i} className={`h-1.5 rounded-full transition-all ${i === slides.shown ? "w-4 bg-[#D4AF37]" : "w-1.5 bg-white/60"}`} />
          ))}
        </div>
      )}
    </div>
  )
}
