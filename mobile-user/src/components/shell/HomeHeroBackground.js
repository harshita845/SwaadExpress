// Home.jsx's hero (web "Brand Top Section"): a 360px media panel with rounded bottom corners
// behind HomeHeader. It shows the admin's fest images/videos, plus the default food photo
// when none of them is an image (withDefaultHeroImage). Images stay 2.5 s; a video plays to
// its end (capped at 15 s). Slides cross-fade over 500 ms under the web's dark gradient, with
// the SwaadExpress wordmark and "Taste, delivered with care" above the search row.
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useVideoPlayer, VideoView } from "expo-video";
import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { Animated, StyleSheet, View } from "react-native";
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

// `loop` only matters when the video is the only slide, which withDefaultHeroImage never
// produces (a video alone always gets the default photo), so it is set once at creation.
function BgVideo({ uri, active, loop, onEnded }) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = loop;
    p.muted = true;
  });
  useEffect(() => {
    // Each time the slide comes back it starts from the beginning, as on the web.
    if (active) player.replay();
    else player.pause();
  }, [player, active]);
  useEffect(() => {
    if (!active || !onEnded) return undefined;
    const sub = player.addListener("playToEnd", onEnded);
    return () => sub.remove();
  }, [player, active, onEnded]);
  // Overlapping videos cross-fade by opacity; a SurfaceView (the Android default) ignores
  // parent opacity and mis-clips, so use a TextureView.
  return (
    <VideoView
      player={player}
      style={StyleSheet.absoluteFill}
      contentFit="cover"
      nativeControls={false}
      surfaceType="textureView"
    />
  );
}

/**
 * One slide of the hero slider (also used by HeroMediaStrip): cross-fades in over 500 ms.
 * paused: the screen is covered by another one (the web unmounts it), so a video stops.
 */
export function HeroSlide({ item, active, index, loop, onEnded, paused = false }) {
  const [opacity] = useState(() => new Animated.Value(active ? 1 : 0));
  useEffect(() => {
    Animated.timing(opacity, { toValue: active ? 1 : 0, duration: 500, useNativeDriver: true }).start();
  }, [active, opacity]);
  const source = typeof item === "string" ? { uri: resolveMediaUrl(item) } : item;
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity, zIndex: active ? 2 : 1 }]}>
      {isVideoUrl(item) ? (
        <BgVideo uri={resolveMediaUrl(item)} active={active && !paused} loop={loop} onEnded={active ? onEnded : undefined} />
      ) : (
        <Image source={source} style={StyleSheet.absoluteFill} contentFit="cover" priority={index === 0 ? "high" : "normal"} />
      )}
    </Animated.View>
  );
}

/**
 * The slider's clock: which slide shows, and `advance` for a video that ends. Images stay
 * 2.5 s; a video plays to its end, capped at 15 s.
 */
export function useHeroRotation(media, paused = false) {
  const [index, setIndex] = useState(0);
  const active = media.length > 0 ? index % media.length : 0;
  const activeIsVideo = isVideoUrl(media[active]);

  const advance = useCallback(() => {
    setIndex((prev) => (prev + 1) % Math.max(media.length, 1));
  }, [media.length]);

  useEffect(() => {
    if (paused || media.length <= 1) return undefined;
    const timer = setTimeout(advance, activeIsVideo ? 15000 : 2500);
    return () => clearTimeout(timer);
  }, [active, activeIsVideo, media.length, advance, paused]);

  return { active, advance };
}

/**
 * images: landing settings festBannerImages. Render absolutely at the top of Home, behind
 * the header; `style` sets the height (360 plus the status bar inset). paused: Home is not
 * the focused screen.
 */
function HomeHeroBackground({ images = [], style, paused = false }) {
  const media = useMemo(() => withDefaultHeroImage(images), [images]);
  const { active, advance } = useHeroRotation(media, paused);

  return (
    <View style={[styles.root, style]} pointerEvents="none">
      <LinearGradient colors={["#1C170D", "#0B0B0B"]} style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, styles.media]}>
        {media.map((item, index) => (
          <HeroSlide
            key={`hero-bg-${index}-${typeof item === "string" ? item : "default"}`}
            item={item}
            index={index}
            active={active === index}
            loop={media.length === 1}
            onEnded={advance}
            paused={paused}
          />
        ))}
        <LinearGradient
          colors={["rgba(11,11,11,0.7)", "rgba(11,11,11,0.12)", "rgba(11,11,11,0.25)", "rgba(11,11,11,0.55)"]}
          locations={[0, 0.38, 0.72, 1]}
          style={[StyleSheet.absoluteFill, styles.wash]}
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
  wash: { zIndex: 3 },
  brand: { position: "absolute", left: 20, bottom: 118, zIndex: 4, gap: 4 },
  wordmark: {
    height: 32,
    width: 32 * WORDMARK_RATIO,
    filter: [{ dropShadow: { offsetX: 0, offsetY: 4, standardDeviation: 18, color: "rgba(0,0,0,0.6)" } }],
  },
  tagline: {
    fontSize: 22,
    lineHeight: 25.3,
    fontWeight: "800",
    color: "#ffffff",
    textShadowColor: "rgba(0,0,0,0.6)",
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 14,
  },
});
