import { useCallback, useEffect, useReducer, useState } from "react";
import { isVideoUrl } from "@/shared/utils/media";

const START = { shown: 0, previous: null, wanted: null, round: 0, ready: [] };

// ready: the media whose first picture is there. wanted: the slide whose turn it is, but whose
// first picture is not there yet; until then the old slide stays.
function slidesReducer(state, { type, item, media }) {
  if (type === "restart") return { ...START, ready: state.ready };
  const show = (index) => ({ ...state, shown: index, previous: state.shown, wanted: null });
  if (type === "ready") {
    const ready = state.ready.includes(item) ? state.ready : [...state.ready, item];
    if (state.wanted !== null && media[state.wanted] === item) return { ...show(state.wanted), ready };
    return ready === state.ready ? state : { ...state, ready };
  }
  const index = ((state.wanted ?? state.shown) + 1) % media.length;
  // None of the others came up: the same slide once more.
  if (index === state.shown) return { ...state, wanted: null, round: state.round + 1 };
  return state.ready.includes(media[index]) ? show(index) : { ...state, wanted: index };
}

/**
 * The clock of the hero slider: a picture stays 2.5 s, a video plays to its end (15 s at most).
 * A slide whose first picture does not come within 4 s is passed over. Stands still while `box`
 * is scrolled out of sight.
 */
export function useHeroSlides(media, box) {
  const [state, dispatch] = useReducer(slidesReducer, START);
  const [inSight, setInSight] = useState(true);
  const list = media.join("|");
  const [knownList, setKnownList] = useState(list);
  if (knownList !== list) {
    setKnownList(list);
    dispatch({ type: "restart" });
  }

  useEffect(() => {
    const watcher = new IntersectionObserver((entries) => setInSight(entries.at(-1).isIntersecting));
    watcher.observe(box.current);
    return () => watcher.disconnect();
  }, [box]);

  const { shown, wanted, round } = state;
  const next = useCallback(() => dispatch({ type: "next", media }), [media]);
  const onReady = useCallback((item) => dispatch({ type: "ready", item, media }), [media]);
  const wait = wanted !== null ? 4000 : isVideoUrl(media[shown]) ? 15000 : 2500;
  useEffect(() => {
    if (!inSight || media.length <= 1) return undefined;
    const timer = setTimeout(next, wait);
    return () => clearTimeout(timer);
  }, [shown, wanted, round, wait, inSight, media.length, next]);

  return { ...state, inSight, next, onReady };
}
