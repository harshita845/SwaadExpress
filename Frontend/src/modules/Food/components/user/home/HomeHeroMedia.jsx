import { useRef } from "react";
import HeroSlides from "@food/components/user/home/HeroSlides";
import { useHeroSlides } from "@food/hooks/useHeroSlides";

/** The pictures and videos behind the home header, one after the other. */
export default function HomeHeroMedia({ media }) {
  const box = useRef(null);
  const slides = useHeroSlides(media, box);

  return (
    <div ref={box} className="absolute inset-0 z-0 overflow-hidden bg-slate-900 pointer-events-auto">
      <HeroSlides media={media} slides={slides} />
      <div className="absolute inset-0 z-[3] bg-[linear-gradient(180deg,rgba(11,11,11,0.7)_0%,rgba(11,11,11,0.12)_38%,rgba(11,11,11,0.25)_72%,rgba(11,11,11,0.55)_100%)]" />
      <div className="absolute left-4 bottom-[106px] z-[4] flex flex-col gap-1 md:hidden">
        <img src="/brand/swaadexpress-wordmark.png" alt="" className="h-7 w-auto self-start drop-shadow-[0_4px_18px_rgba(0,0,0,0.6)]" draggable={false} />
        <span className="text-[20px] leading-[1.15] font-extrabold text-white drop-shadow-[0_2px_14px_rgba(0,0,0,0.6)]">Taste, delivered<br />with care</span>
      </div>
    </div>
  );
}
