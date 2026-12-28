import { useEffect, useRef } from "react";
import { DEFAULT_HERO_IMAGE, getMediaUrl, isVideoUrl } from "@/shared/utils/media";

const LAYER = "absolute inset-0 w-full h-full object-cover";

function HeroVideo({ src, style, playing, round, onReady, onEnded }) {
  const video = useRef(null);
  useEffect(() => {
    if (playing) video.current.play().catch(() => {});
    else video.current.pause();
  }, [playing, round]);
  // Back to its beginning once it has faded out.
  const hidden = style.opacity === 0 && !playing;
  useEffect(() => {
    if (!hidden) return undefined;
    const rewind = setTimeout(() => { video.current.currentTime = 0; }, 600);
    return () => clearTimeout(rewind);
  }, [hidden]);
  return (
    <video ref={video} src={src} className={LAYER} style={style} onLoadedData={onReady} onEnded={onEnded} muted playsInline preload="metadata" />
  );
}

/**
 * The slides of the hero slider; `slides` comes from useHeroSlides. They lie on each other in a
 * fixed order: of two slides the lower one just stays and the upper one fades, in or out, so the
 * background never shows. The next slide loads once the current one is there.
 */
export default function HeroSlides({ media, slides }) {
  const { shown, previous, wanted, round, ready, inSight, onReady, next } = slides;
  const upcoming = wanted ?? (ready.includes(media[shown]) ? (shown + 1) % media.length : null);
  return (
    <>
      {!ready.includes(media[0]) && media[0] !== DEFAULT_HERO_IMAGE && (
        <img src={DEFAULT_HERO_IMAGE} alt="" className={LAYER} fetchPriority="high" draggable={false} />
      )}
      {media.map((item, i) => {
        if (i !== shown && i !== upcoming && !ready.includes(item)) return null;
        const style = {
          opacity: i === shown || (i === previous && i < shown) ? 1 : 0,
          transition: previous !== null && i === Math.max(shown, previous) ? "opacity 500ms ease-in-out" : "none",
        };
        return isVideoUrl(item) ? (
          <HeroVideo
            key={`${i}-${item}`}
            src={getMediaUrl(item)}
            style={style}
            playing={inSight && (i === shown || i === wanted)}
            round={round}
            onReady={() => onReady(item)}
            onEnded={i === shown ? next : undefined}
          />
        ) : (
          <img
            key={`${i}-${item}`}
            src={getMediaUrl(item)}
            alt=""
            className={LAYER}
            style={style}
            fetchPriority={i === 0 ? "high" : undefined}
            onLoad={(e) => e.currentTarget.decode().catch(() => {}).then(() => onReady(item))}
            draggable={false}
          />
        );
      })}
    </>
  );
}
