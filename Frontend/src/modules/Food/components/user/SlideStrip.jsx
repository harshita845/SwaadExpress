import { useEffect, useImperativeHandle, useRef, useState } from "react";

/**
 * Slides that the browser itself scrolls, so they follow the finger. After the last one comes the
 * first again. children(i, near): slide i; near is false while its picture need not be loaded yet.
 * every: change by themselves after so many ms, only while on the screen and never under a finger.
 * swipe={false}: for a slider inside a row that is swiped as a whole.
 * onChange(i): the slide now shown (pass a stable function). ref.show(i): go to a slide.
 */
export default function SlideStrip({ ref, count, every = 0, swipe = true, onChange, children }) {
  const many = count > 1;
  const box = useRef(null);
  const touched = useRef(false);
  const restTimer = useRef(0);
  // One more than the slides: the copy of the first one at the end.
  const [position, setPosition] = useState(0);
  const [onScreen, setOnScreen] = useState(false);
  const [loadedTo, setLoadedTo] = useState(0);
  const index = many ? position % count : 0;

  useEffect(() => {
    onChange?.(index);
  }, [index, onChange]);

  useEffect(() => {
    if (!many) return undefined;
    const watcher = new IntersectionObserver((entries) => setOnScreen(entries.at(-1).isIntersecting), { threshold: 0.5 });
    watcher.observe(box.current);
    return () => {
      watcher.disconnect();
      clearTimeout(restTimer.current);
    };
  }, [many]);

  useEffect(() => {
    if (onScreen) setLoadedTo((to) => Math.max(to, position + 1));
  }, [onScreen, position]);

  const show = (i) => {
    const el = box.current;
    el?.scrollTo({ left: i * el.clientWidth, behavior: "smooth" });
  };
  useImperativeHandle(ref, () => ({ show }), []);

  useEffect(() => {
    if (!every || !many || !onScreen) return undefined;
    const timer = setInterval(() => {
      if (!touched.current && !document.hidden) show(position + 1);
    }, every);
    return () => clearInterval(timer);
  }, [every, many, onScreen, position]);

  // Once it rests on the copy at the end, it continues from the real first slide.
  const restSoon = () => {
    clearTimeout(restTimer.current);
    restTimer.current = setTimeout(() => {
      const el = box.current;
      if (!el?.clientWidth || touched.current) return;
      if (Math.round(el.scrollLeft / el.clientWidth) >= count) el.scrollTo({ left: 0, behavior: "instant" });
    }, 150);
  };
  const onScroll = () => {
    const el = box.current;
    if (el?.clientWidth) setPosition(Math.round(el.scrollLeft / el.clientWidth));
    restSoon();
  };
  const onTouchEnd = () => {
    touched.current = false;
    restSoon();
  };

  if (!many) return <div className="h-full w-full">{count ? children(0, true) : null}</div>;
  return (
    <div
      ref={box}
      tabIndex={-1}
      onScroll={onScroll}
      onTouchStart={() => {
        touched.current = true;
      }}
      onTouchEnd={onTouchEnd}
      onTouchCancel={onTouchEnd}
      className={`flex h-full w-full overflow-y-hidden outline-none scrollbar-hide ${
        swipe ? "snap-x snap-mandatory overflow-x-auto overscroll-x-contain" : "overflow-x-hidden"
      }`}
    >
      {Array.from({ length: count + 1 }, (_, i) => (
        <div key={i} aria-hidden={i === count || undefined} className="h-full w-full shrink-0 snap-start snap-always overflow-hidden">
          {children(i % count, i <= loadedTo)}
        </div>
      ))}
    </div>
  );
}
