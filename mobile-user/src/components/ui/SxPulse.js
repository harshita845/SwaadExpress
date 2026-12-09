// The web's `sx-pulse` keyframes (global.css): a gold box-shadow ring that grows to 8px and
// fades out, then back, forever. Wrap a fixed-size child; `radius` matches its corners.
import { useEffect, useState } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";

export default function SxPulse({ children, radius, duration = 2200, spread = 8, style }) {
  const [v] = useState(() => new Animated.Value(0));
  const [size, setSize] = useState(null);
  useEffect(() => {
    const half = duration / 2;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 1, duration: half, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(v, { toValue: 0, duration: half, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [v, duration]);
  // Grow by `spread` on every side: scale is per-axis so non-square children keep an even ring.
  const scaleX = size ? v.interpolate({ inputRange: [0, 1], outputRange: [1, 1 + (2 * spread) / size.w] }) : 1;
  const scaleY = size ? v.interpolate({ inputRange: [0, 1], outputRange: [1, 1 + (2 * spread) / size.h] }) : 1;
  const opacity = v.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0] });
  return (
    <View
      style={style}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        if (width && height) setSize({ w: width, h: height });
      }}
    >
      <Animated.View
        pointerEvents="none"
        style={[styles.ring, { borderRadius: radius, opacity, transform: [{ scaleX }, { scaleY }] }]}
      />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  ring: { ...StyleSheet.absoluteFill, backgroundColor: "rgb(212,175,55)" },
});
