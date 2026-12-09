// Port of components/user/home/HeroMediaStrip.jsx: the home page's hero slider (the admin's fest
// videos/images, or the default food photo) as a compact 16:9 card, for pages such as Search.
// Same timing as Home: images 2.5 s, videos play to the end (capped at 15 s).
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useIsFocused } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Animated, StyleSheet, View } from "react-native";
import { getPublicLandingSettings } from "../../api";
import { useAppLocation } from "../../context/LocationContext";
import { HeroSlide, WORDMARK, WORDMARK_RATIO, useHeroRotation, withDefaultHeroImage } from "../shell/HomeHeroBackground";
import Text from "../ui/Text";

// The slide dots: the active one widens to a gold bar (web transition-all, 150 ms).
function Dot({ active }) {
  const [v] = useState(() => new Animated.Value(active ? 1 : 0));
  useEffect(() => {
    Animated.timing(v, { toValue: active ? 1 : 0, duration: 150, useNativeDriver: false }).start();
  }, [active, v]);
  return (
    <Animated.View
      style={[
        styles.dot,
        {
          width: v.interpolate({ inputRange: [0, 1], outputRange: [6, 16] }),
          backgroundColor: v.interpolate({ inputRange: [0, 1], outputRange: ["rgba(255,255,255,0.6)", "rgba(212,175,55,1)"] }),
        },
      ]}
    />
  );
}

export default function HeroMediaStrip({ style }) {
  const { zoneId } = useAppLocation();
  const isFocused = useIsFocused();
  const [media, setMedia] = useState([]);

  useEffect(() => {
    let cancelled = false;
    getPublicLandingSettings(zoneId || null)
      .then((settings) => {
        if (cancelled) return;
        const images = Array.isArray(settings?.festBannerImages) ? settings.festBannerImages : [];
        setMedia(withDefaultHeroImage(images));
      })
      .catch(() => {
        if (!cancelled) setMedia(withDefaultHeroImage([]));
      });
    return () => {
      cancelled = true;
    };
  }, [zoneId]);

  const items = useMemo(() => media.filter(Boolean), [media]);
  // Stop the video while another screen (a restaurant opened from the results) covers this one.
  const { active, advance } = useHeroRotation(items, !isFocused);

  if (!items.length) return null;

  return (
    <View style={[styles.root, style]} pointerEvents="none">
      {items.map((item, i) => (
        <HeroSlide
          key={`strip-${i}-${typeof item === "string" ? item : "default"}`}
          item={item}
          index={i}
          active={i === active}
          loop={items.length === 1}
          onEnded={advance}
          paused={!isFocused}
        />
      ))}
      <LinearGradient
        colors={["rgba(11,11,11,0.05)", "rgba(11,11,11,0.05)", "rgba(11,11,11,0.65)"]}
        locations={[0, 0.4, 1]}
        style={[StyleSheet.absoluteFill, styles.wash]}
      />
      <View style={styles.brand}>
        <Image source={WORDMARK} style={styles.wordmark} contentFit="contain" />
        <Text style={styles.tagline}>Taste, delivered with care</Text>
      </View>
      {items.length > 1 ? (
        <View style={styles.dots}>
          {items.map((_, i) => (
            <Dot key={i} active={i === active} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    overflow: "hidden",
    borderRadius: 24,
    backgroundColor: "#0B0B0B",
    boxShadow: "0px 14px 34px -18px rgba(140,105,20,0.8)",
    aspectRatio: 16 / 9,
  },
  wash: { zIndex: 3 },
  brand: { position: "absolute", left: 16, bottom: 12, zIndex: 4, gap: 2 },
  wordmark: {
    alignSelf: "flex-start",
    height: 24,
    width: 24 * WORDMARK_RATIO,
    filter: [{ dropShadow: { offsetX: 0, offsetY: 4, standardDeviation: 18, color: "rgba(0,0,0,0.6)" } }],
  },
  tagline: {
    fontSize: 16,
    lineHeight: 20,
    fontWeight: "800",
    color: "#ffffff",
    textShadowColor: "rgba(0,0,0,0.6)",
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 14,
  },
  dots: { position: "absolute", right: 12, bottom: 12, zIndex: 4, flexDirection: "row", gap: 4 },
  dot: { height: 6, borderRadius: 999 },
});
