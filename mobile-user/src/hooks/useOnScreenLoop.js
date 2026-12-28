// Repeats an effect, but only while its box is on the screen. An endless animation that was scrolled out of view
// still makes Android draw the page 60 times a second: the scrolled home page used 69 % of a processor core.
import { useEffect } from "react";
import { Dimensions } from "react-native";
import useLatest from "./useLatest";

const LOOK_AGAIN_MS = 1000;

/** value: the effect's Animated.Value, 0 at the start of each round. makeRound: returns the animation of one round. */
export default function useOnScreenLoop(boxRef, value, makeRound, delay = 0) {
  const latestRound = useLatest(makeRound);
  useEffect(() => {
    let isActive = true;
    let timer = null;
    let round = null;
    const look = () => {
      timer = setTimeout(look, LOOK_AGAIN_MS);
      boxRef.current?.measureInWindow((x, y, width, height) => {
        const screen = Dimensions.get("window");
        const isShown = width > 0 && x < screen.width && x + width > 0 && y < screen.height && y + height > 0;
        if (!isActive || !isShown) return;
        clearTimeout(timer);
        value.setValue(0);
        round = latestRound.current();
        round.start(({ finished }) => {
          if (finished && isActive) look();
        });
      });
    };
    timer = setTimeout(look, delay);
    return () => {
      isActive = false;
      clearTimeout(timer);
      round?.stop();
    };
  }, [boxRef, value, latestRound, delay]);
}
