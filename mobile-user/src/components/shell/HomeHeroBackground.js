// Home.jsx's hero (web "Brand Top Section"): a 360px media panel with rounded bottom corners
// behind HomeHeader. It shows the admin's fest images/videos, plus the default food photo
// when none of them is an image (withDefaultHeroImage), under the web's dark gradient, with
// the SwaadExpress wordmark and "Taste, delivered with care" above the search row.
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { VideoView } from "expo-video";
import { memo, useCallback, useEffect, useMemo, useReducer, useState } from "react";
import { Animated, StyleSheet, View } from "react-native";
import { useShownVideo } from "../../hooks/useShownVideo";
import { resolveMediaUrl } from "../ui/AppImage";
import Text from "../ui/Text";

// Frontend/public/images/hero_bg.png as a JPEG (no transparency): half the size, quicker to decode.
export const DEFAULT_HERO_IMAGE = require("../../../assets/images/brand/hero_bg.jpg");
export const WORDMARK = require("../../../assets/images/brand/swaadexpress-wordmark.png");
export const WORDMARK_RATIO = 1006 / 306;

const VIDEO_URL_REGEX = /\.(mp4|webm|mov|ogg)(\?.*)?$/i;
export const isVideoUrl = (url) =>
  typeof url === "string" && (VIDEO_URL_REGEX.test(url.trim()) || /\/video\/upload\//i.test(url));

/** Hero slider media: admin uploads, plus the default photo when none of them is an image. */
export function withDefaultHeroImage(media) {
  const list = Array.isArray(media) ? media.filter((m) => typeof m === "string" && m.trim()) : [];
  return list.some((m) => !isVideoUrl(m)) ? list : [DEFAULT_HERO_IMAGE, ...list];
}

const FADE_MS = 500;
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
 * The slider's clock: images stay 2.5 s, a video plays to its end (15 s at most). A slide whose
 * first picture does not come within 4 s is passed over.
 */
export function useHeroSlides(media, paused = false) {
  const [state, dispatch] = useReducer(slidesReducer, START);
  const list = media.join("|");
  const [knownList, setKnownList] = useState(list);
  if (knownList !== list) {
    setKnownList(list);
    dispatch({ type: "restart" });
  }

  const { shown, wanted, round } = state;
  const next = useCallback(() => dispatch({ type: "next", media }), [media]);
  const onReady = useCallback((item) => dispatch({ type: "ready", item, media }), [media]);
  const wait = wanted !== null ? 4000 : isVideoUrl(media[shown]) ? 15000 : 2500;
  useEffect(() => {
    if (paused || media.length <= 1) return undefined;
    const timer = setTimeout(next, wait);
    return () => clearTimeout(timer);
  }, [shown, wanted, round, wait, paused, media.length, next]);

  return { ...state, next, onReady };
}

function BgVideo({ uri, playing, round, onReady, onEnded }) {
  const { player, onLayout } = useShownVideo(uri, (p) => {
    p.muted = true;
  });
  useEffect(() => {
    // Each time the slide comes back it starts from the beginning, as on the web.
    if (playing) {
      player.replay();
      return undefined;
    }
    player.pause();
    const rewind = setTimeout(() => {
      player.currentTime = 0;
    }, FADE_MS + 100);
    return () => clearTimeout(rewind);
  }, [player, playing, round]);
  useEffect(() => {
    if (!playing || !onEnded) return undefined;
    const sub = player.addListener("playToEnd", onEnded);
    return () => sub.remove();
  }, [player, playing, onEnded]);
  // Overlapping videos cross-fade by opacity; a SurfaceView (the Android default) ignores
  // parent opacity and mis-clips, so use a TextureView.
  return (
    <VideoView
      player={player}
      style={StyleSheet.absoluteFill}
      contentFit="cover"
      nativeControls={false}
      surfaceType="textureView"
      onLayout={onLayout}
      onFirstFrameRender={onReady}
    />
  );
}

function HeroSlide({ item, visible, fades, playing, round, onReady, onEnded }) {
  const [opacity] = useState(() => new Animated.Value(visible ? 1 : 0));
  useEffect(() => {
    Animated.timing(opacity, { toValue: visible ? 1 : 0, duration: fades ? FADE_MS : 0, useNativeDriver: true }).start();
  }, [visible, fades, opacity]);
  const ready = useCallback(() => onReady(item), [item, onReady]);
  // needsOffscreenAlphaCompositing: without it Android fades a video over black, not over the slide below.
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity }]} needsOffscreenAlphaCompositing>
      {isVideoUrl(item) ? (
        <BgVideo uri={resolveMediaUrl(item)} playing={playing} round={round} onReady={ready} onEnded={onEnded} />
      ) : (
        <Image
          source={typeof item === "string" ? { uri: resolveMediaUrl(item) } : item}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          priority="high"
          onDisplay={ready}
        />
      )}
    </Animated.View>
  );
}

/**
 * The slides of the hero slider (also used by HeroMediaStrip); `slides` comes from useHeroSlides.
 * They lie on each other in a fixed order, without zIndex: when that changes, Android takes a
 * view out and puts it back, which shows as a black flash. So of two slides the lower one just
 * stays and the upper one fades, in or out. The next slide loads once the current one is there.
 * paused: the screen is covered by another one (the web unmounts it), so a video stops.
 */
export function HeroSlides({ media, slides, paused = false }) {
  const { shown, previous, wanted, round, ready, onReady, next } = slides;
  const upcoming = wanted ?? (ready.includes(media[shown]) ? (shown + 1) % media.length : null);
  return (
    <>
      {ready.includes(media[0]) || media[0] === DEFAULT_HERO_IMAGE ? null : (
        <Image source={DEFAULT_HERO_IMAGE} style={StyleSheet.absoluteFill} contentFit="cover" priority="high" />
      )}
      {media.map((item, index) =>
        index === shown || index === upcoming || ready.includes(item) ? (
          <HeroSlide
            key={`${index}-${item}`}
            item={item}
            visible={index === shown || (index === previous && index < shown)}
            fades={previous !== null && index === Math.max(shown, previous)}
            playing={index === shown && !paused}
            round={round}
            onReady={onReady}
            onEnded={ready.includes(item) ? next : undefined}
          />
        ) : null
      )}
    </>
  );
}

/**
 * images: landing settings festBannerImages. Render absolutely at the top of Home, behind
 * the header; `style` sets the height (360 plus the status bar inset). paused: Home is not
 * the focused screen, or the hero is scrolled out of sight.
 */
function HomeHeroBackground({ images = [], style, paused = false }) {
  const media = useMemo(() => withDefaultHeroImage(images), [images]);
  const slides = useHeroSlides(media, paused);

  return (
    <View style={[styles.root, style]} pointerEvents="none">
      <LinearGradient colors={["#1C170D", "#0B0B0B"]} style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, styles.media]}>
        <HeroSlides media={media} slides={slides} paused={paused} />
        <LinearGradient
          colors={["rgba(11,11,11,0.7)", "rgba(11,11,11,0.12)", "rgba(11,11,11,0.25)", "rgba(11,11,11,0.55)"]}
          locations={[0, 0.38, 0.72, 1]}
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.brand}>
          <Image source={WORDMARK} style={styles.wordmark} contentFit="contain" />
          <Text style={styles.tagline}>{"Taste, delivered\nwith care"}</Text>
        </View>
      </View>
    </View>
  );
}

// Memoized: Home re-renders when its sticky header engages; the video slides need not.
export default memo(HomeHeroBackground);

const styles = StyleSheet.create({
  root: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 360,
    overflow: "hidden",
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    boxShadow: "0px 10px 15px -3px rgba(0,0,0,0.1), 0px 4px 6px -4px rgba(0,0,0,0.1)",
    zIndex: 0,
  },
  media: { backgroundColor: "#0f172b" },
  brand: { position: "absolute", left: 20, bottom: 118, gap: 4 },
  wordmark: {
    height: 32,
    width: 32 * WORDMARK_RATIO,
    filter: [{ dropShadow: { offsetX: 0, offsetY: 4, standardDeviation: 18, color: "rgba(0,0,0,0.6)" } }],
  },
  tagline: {
    fontSize: 20,
    lineHeight: 23,
    fontWeight: "800",
    color: "#ffffff",
    textShadowColor: "rgba(0,0,0,0.6)",
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 14,
  },
});
