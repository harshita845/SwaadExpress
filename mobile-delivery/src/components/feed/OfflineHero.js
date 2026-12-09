// DeliveryHomeV2 offline body: #f8f9fa "fake map" (4 % dot grid + 6 % SVG roads), the round
// delivery_avatar with a soft bg-blue-500/20 glow (blue is re-skinned gold on the web), and the
// "You are Offline" card. Like the web's `absolute inset-0 top-[-120px]`, the layer starts 120 px
// above the feed so the centred content sits 60 px higher than the visible middle.
import { Image, StyleSheet, View } from "react-native";
import Svg, { Circle, Defs, Path, Pattern, RadialGradient, Rect, Stop } from "react-native-svg";
import { brand, tw } from "../../theme/tokens";
import Text from "../ui/Text";
import { p } from "./palette";

const AVATAR = require("../../../assets/images/delivery_avatar.jpg");
const SIZE = 224; // w-56
const GLOW = SIZE * 1.5 + 120; // scale-150 + blur-[60px]

export default function OfflineHero() {
  return (
    <View style={[styles.layer, styles.wrap]}>
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill} pointerEvents="none">
        <Defs>
          <Pattern id="dots" x="0" y="0" width="24" height="24" patternUnits="userSpaceOnUse">
            <Circle cx="12" cy="12" r="2" fill="#000" />
          </Pattern>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#dots)" opacity={0.04} />
      </Svg>
      <Svg width="100%" height="100%" style={[StyleSheet.absoluteFill, { opacity: 0.06 }]} pointerEvents="none">
        <Path d="M -100,200 Q 150,250 300,100 T 800,300" stroke="#000" strokeWidth={8} fill="none" />
        <Path d="M 200,-100 Q 250,150 100,300 T 300,800" stroke="#000" strokeWidth={6} fill="none" />
        <Path d="M 400,-100 Q 350,150 500,400 T 200,800" stroke="#000" strokeWidth={10} fill="none" />
      </Svg>

      <View style={styles.content}>
        <View style={styles.avatarWrap}>
          <Svg width={GLOW} height={GLOW} style={styles.glow} pointerEvents="none">
            <Defs>
              <RadialGradient id="glow" cx="50%" cy="50%" r="50%">
                <Stop offset="0" stopColor={p.blue500} stopOpacity={0.2} />
                <Stop offset="0.47" stopColor={p.blue500} stopOpacity={0.2} />
                <Stop offset="0.62" stopColor={p.blue500} stopOpacity={0.16} />
                <Stop offset="0.74" stopColor={p.blue500} stopOpacity={0.1} />
                <Stop offset="0.87" stopColor={p.blue500} stopOpacity={0.035} />
                <Stop offset="1" stopColor={p.blue500} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Circle cx={GLOW / 2} cy={GLOW / 2} r={GLOW / 2} fill="url(#glow)" />
          </Svg>
          <Image source={AVATAR} style={styles.avatar} resizeMode="cover" />
        </View>
        <View style={styles.card}>
          <Text style={styles.title}>You are Offline</Text>
          <Text style={styles.sub}>Go online to receive orders</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  layer: { position: "absolute", left: 0, right: 0, top: -120, bottom: 0 },
  wrap: { backgroundColor: brand.offlinePlaceholder, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  content: { zIndex: 10, alignItems: "center", marginTop: 128 },
  avatarWrap: { marginTop: 40, alignItems: "center", justifyContent: "center" },
  glow: { position: "absolute", left: (SIZE - GLOW) / 2, top: (SIZE - GLOW) / 2 },
  avatar: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    borderWidth: 8,
    borderColor: "#ffffff",
    boxShadow: "0px 20px 60px rgba(0,0,0,0.25)",
  },
  card: {
    marginTop: 32,
    // bg-white/90 + backdrop-blur-md over the gold glow renders a faint cream (#fcf9f5) on the web.
    backgroundColor: "rgba(252,249,245,0.94)",
    paddingHorizontal: 32,
    paddingVertical: 20,
    borderRadius: 24,
    alignItems: "center",
    // rounded-3xl theme rule: #ECE5D3 border and the soft card shadow win over border-gray-100/50 + shadow-[...]
    borderWidth: 1,
    borderColor: brand.dvBorder,
    ...brand.cardShadow,
  },
  title: { color: tw.gray900, fontWeight: "900", textTransform: "uppercase", letterSpacing: 1.8, fontSize: 18 },
  sub: { color: tw.gray500, fontWeight: "700", fontSize: 12, textTransform: "uppercase", letterSpacing: 0.6, marginTop: 6 },
});
