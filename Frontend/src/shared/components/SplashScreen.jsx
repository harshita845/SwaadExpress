import React, { useState, useEffect, useRef } from 'react';

const WORDMARK = '/brand/swaadexpress-wordmark.png';

/**
 * Brand splash: gold wordmark on ink with a metallic sheen.
 * CSS-only (no AnimatePresence), so a fast unmount can't throw removeChild errors.
 * index.html shows the same picture until the app is loaded: keep the wordmark in the same place there.
 */
export default function SplashScreen({ onFinish }) {
  const [leaving, setLeaving] = useState(false);
  const finishRef = useRef(onFinish);
  finishRef.current = onFinish;

  useEffect(() => {
    let done;
    const timer = setTimeout(() => {
      setLeaving(true);
      done = setTimeout(() => finishRef.current?.(), 300);
    }, 650);
    return () => {
      clearTimeout(timer);
      clearTimeout(done);
    };
  }, []);

  return (
    <div
      role="presentation"
      className="fixed inset-0 z-[99999] flex items-center justify-center overflow-hidden bg-[#0B0B0B]"
      style={{ transition: 'opacity 550ms ease, filter 550ms ease', opacity: leaving ? 0 : 1, filter: leaving ? 'blur(6px)' : 'none' }}
    >
      <div
        className="pointer-events-none absolute inset-0"
        style={{ background: 'radial-gradient(60% 45% at 50% 48%, rgba(212,175,55,0.18) 0%, rgba(140,105,20,0.06) 45%, transparent 75%)' }}
      />
      <div className="pointer-events-none absolute inset-4 rounded-[28px] border border-[#D4AF37]/15 md:inset-8" />

      <div className="relative flex w-full flex-col items-center px-8 text-center">
        <div className="animate-gold-pulse absolute h-64 w-64 rounded-full bg-[#D4AF37]/10 blur-[90px] md:h-96 md:w-96" aria-hidden />

        <div className="relative w-[78vw] max-w-[560px]">
          <img
            src={WORDMARK}
            alt="SwaadExpress"
            draggable={false}
            className="relative w-full select-none drop-shadow-[0_8px_30px_rgba(212,175,55,0.25)]"
          />
          {/* Sheen clipped to the letterforms */}
          <div
            aria-hidden
            className="gold-sheen absolute inset-0"
            style={{ WebkitMaskImage: `url(${WORDMARK})`, maskImage: `url(${WORDMARK})`, WebkitMaskSize: '100% 100%', maskSize: '100% 100%' }}
          />
        </div>

        <div className="animate-rise-in mt-8 h-px w-40 bg-gradient-to-r from-transparent via-[#D4AF37] to-transparent" />
        <p className="animate-rise-in mt-5 text-[10px] font-semibold uppercase tracking-[0.5em] text-[#E6C35C]/80 md:text-xs">
          Taste, delivered with care
        </p>
      </div>
    </div>
  );
}
