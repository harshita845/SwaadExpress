import { useVideoPlayer } from "expo-video";
import { useCallback, useEffect, useState } from "react";
import { Platform } from "react-native";

/**
 * The player for a video of the page (home slider, intro); give onLayout to its VideoView.
 * On Android the video is kept on the phone: loaded from the internet once, not at every start.
 * A video that is there that fast would start before its view has a surface and be moved onto it
 * while running; some of the decoder's pictures then stay black and flash by every half second.
 * So the player gets the video once its view has been drawn. onLayout alone is too early (it
 * comes before the drawing); the timer after it runs in Android's drawing loop. Until then the
 * player is empty, and an empty player reports "playToEnd".
 */
export function useShownVideo(uri, setup) {
  const isAndroid = Platform.OS === "android";
  const [laidOut, setLaidOut] = useState(false);
  const [drawn, setDrawn] = useState(!isAndroid);
  const player = useVideoPlayer(drawn ? { uri, useCaching: isAndroid } : null, setup);
  const onLayout = useCallback(() => setLaidOut(true), []);
  useEffect(() => {
    if (!laidOut || drawn) return undefined;
    const timer = setTimeout(() => setDrawn(true), 200);
    return () => clearTimeout(timer);
  }, [laidOut, drawn]);
  return { player, onLayout };
}
