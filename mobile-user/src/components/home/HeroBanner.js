// Port of components/user/home/HeroBanner.jsx: admin hero banners, the next one every 3.5 s,
// swipeable, with dots and a glint. Tapping opens the banner's first linked restaurant.
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useTheme } from "../../theme/ThemeContext";
import { AppImage, Skeleton, SlideStrip } from "../ui";
import { Shine } from "./anim";

const AUTO_SLIDE_MS = 3500;
const HEIGHT = 180;

function HeroBannerSkeleton() {
  return (
    <View style={styles.wrap}>
      <View style={styles.skel}>
        <LinearGradient
          colors={["#fff8ef", "#fff0de", "#ffe3c5"]}
          locations={[0, 0.48, 1]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.skelInner}>
          <View style={styles.skelTop}>
            <Skeleton style={[styles.skelBlock, { width: 40, height: 40, backgroundColor: "rgba(255,255,255,0.6)" }]} />
            <Skeleton style={[styles.skelBlock, { width: 96, height: 40, backgroundColor: "rgba(255,255,255,0.65)" }]} />
          </View>
          <View style={styles.skelText}>
            <Skeleton style={[styles.skelBlock, { width: 96, height: 16, backgroundColor: "rgba(255,255,255,0.55)" }]} />
            <Skeleton style={{ width: "75%", height: 36, borderRadius: 16, backgroundColor: "rgba(255,255,255,0.7)" }} />
            <Skeleton style={[styles.skelBlock, { width: "66%", height: 16, backgroundColor: "rgba(255,255,255,0.55)" }]} />
          </View>
        </View>
      </View>
    </View>
  );
}

/** images: banner image URLs. bannersData: the banner docs (linkedRestaurants). loading: skeleton. */
export default function HeroBanner({ images = [], bannersData = [], loading = false }) {
  const { isDark } = useTheme();
  const [currentIndex, setCurrentIndex] = useState(0);
  const [width, setWidth] = useState(0);

  if (loading) return <HeroBannerSkeleton />;
  if (images.length === 0) return null;

  const openBanner = (index) => {
    const first = bannersData[index]?.linkedRestaurants?.[0];
    if (first) router.push(`/restaurants/${first.slug || first.restaurantId || first._id}`);
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.shell} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        <View style={[styles.stage, { backgroundColor: isDark ? "#111111" : "#f9fafb" }]}>
          <SlideStrip count={images.length} every={AUTO_SLIDE_MS} onChange={setCurrentIndex}>
            {(index, near) => (
              <Pressable
                style={styles.slide}
                onPress={() => openBanner(index)}
                accessibilityRole="button"
                accessibilityLabel={`Open hero banner ${index + 1}`}
              >
                {near ? (
                  <AppImage
                    src={images[index]}
                    style={styles.slideImg}
                    contentFit="contain"
                    placeholderType="none"
                    priority={index === 0}
                  />
                ) : null}
              </Pressable>
            )}
          </SlideStrip>
          <View style={styles.shineLayer} pointerEvents="none">
            <Shine width={width} duration={2500} mode="keyframe" alpha={0.3} skew={-20} />
          </View>
        </View>
        {images.length > 1 ? (
          <View style={styles.dots} pointerEvents="none">
            {images.map((_, index) => (
              <View
                key={`dot-${index}`}
                style={[
                  styles.dot,
                  index === currentIndex
                    ? { width: 16, backgroundColor: "rgba(255,255,255,0.9)" }
                    : { width: 6, backgroundColor: "rgba(255,255,255,0.4)" },
                ]}
              />
            ))}
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 16, paddingVertical: 8 },
  shell: {
    overflow: "hidden",
    borderRadius: 16,
    backgroundColor: "#ffffff",
    boxShadow: "0px 1px 2px rgba(0,0,0,0.05)",
  },
  stage: { height: HEIGHT },
  slide: { width: "100%", height: "100%" },
  shineLayer: { ...StyleSheet.absoluteFill, zIndex: 10, overflow: "hidden" },
  slideImg: { width: "100%", height: "100%", backgroundColor: "transparent" },
  dots: { position: "absolute", bottom: 12, left: 0, right: 0, zIndex: 30, flexDirection: "row", justifyContent: "center", gap: 6 },
  dot: { height: 6, borderRadius: 3 },
  skel: { height: 224, borderRadius: 16, overflow: "hidden", borderWidth: 1, borderColor: "rgba(255,255,255,0.5)", boxShadow: "0px 18px 60px rgba(235,89,14,0.14)" },
  skelInner: { flex: 1, padding: 20, justifyContent: "space-between" },
  skelTop: { flexDirection: "row", justifyContent: "space-between", gap: 16 },
  skelText: { maxWidth: "70%", width: "70%", gap: 12 },
  skelBlock: { borderRadius: 999 },
});
