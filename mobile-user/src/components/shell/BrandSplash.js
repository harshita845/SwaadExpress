// Branded launch splash: the full SwaadExpress logo on the same colour as the native splash
// (app.config.js expo-splash-screen backgroundColor), so the hand-off from the native splash is
// seamless. Shown for at least MIN_MS, then fades out. Mounted once at the root, over the screens.
import { useEffect, useState } from "react";
import { Animated, Easing, Image, StyleSheet, useWindowDimensions } from "react-native";

export const SPLASH_BACKGROUND = "#090909";
const MIN_MS = 650; // as on the website
const logo = require("../../../assets/splash-logo.png");
const logoSize = Image.resolveAssetSource(logo);
const LOGO_ASPECT = logoSize?.width && logoSize?.height ? logoSize.width / logoSize.height : 2;

export default function BrandSplash() {
  const { width: screenW } = useWindowDimensions();
  const [visible, setVisible] = useState(true);
  const [fade] = useState(() => new Animated.Value(1));
  const [grow] = useState(() => new Animated.Value(0));

  useEffect(() => {
    Animated.timing(grow, { toValue: 1, duration: 700, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    const timer = setTimeout(() => {
      Animated.timing(fade, { toValue: 0, duration: 300, useNativeDriver: true }).start(() => setVisible(false));
    }, MIN_MS);
    return () => clearTimeout(timer);
  }, [fade, grow]);

  if (!visible) return null;
  const logoW = Math.min(screenW * 0.86, 520);
  return (
    <Animated.View style={[styles.fill, { opacity: fade }]} pointerEvents="auto">
      <Animated.Image
        source={logo}
        resizeMode="contain"
        style={{
          width: logoW,
          height: logoW / LOGO_ASPECT,
          transform: [{ scale: grow.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }) }],
        }}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: {
    ...StyleSheet.absoluteFill,
    backgroundColor: SPLASH_BACKGROUND,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 9999,
    elevation: 9999,
  },
});
