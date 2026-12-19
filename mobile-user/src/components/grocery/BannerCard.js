// One banner as the admin set it up (web: Grocery/shared/BannerCard.jsx).
import { LinearGradient } from "expo-linear-gradient";
import { ChevronRight } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import Text from "../ui/Text";
import { GoldFill, INK, Picture, inkOn } from "./ui";

function Button({ text, light }) {
  if (!text) return null;
  const color = light ? INK : "#F3D27A";
  return (
    <View style={[styles.button, { backgroundColor: light ? "#ffffff" : INK }]}>
      <Text numberOfLines={1} style={{ flexShrink: 1, fontSize: 12, fontWeight: "800", color }}>
        {text}
      </Text>
      <ChevronRight size={14} color={color} />
    </View>
  );
}

export default function BannerCard({ banner, width, big }) {
  const { style, image, title, subtitle, buttonText, backgroundColor } = banner;
  const height = width / 2;
  if (style === "card") {
    const ink = inkOn(backgroundColor);
    const dark = ink === "#FFFFFF"; // white words: they must stay clear of the white disc
    return (
      <View style={[styles.box, { width, height, backgroundColor: backgroundColor || undefined }]}>
        {backgroundColor ? null : <GoldFill />}
        <View style={[styles.glow, dark && { backgroundColor: "#ffffff" }, { width: height * 1.25, height: height * 1.25, borderRadius: height, right: -width * (dark ? 0.16 : 0.08), top: -height * 0.125 }]} />
        {image ? (
          <View style={[styles.pictureCard, { width: width * 0.36, height: height * 0.8, right: width * 0.04, top: height * 0.1 }]}>
            <Picture src={image} style={{ flex: 1 }} />
          </View>
        ) : null}
        <View style={[styles.cardText, dark && { width: "54%" }]}>
          <Text numberOfLines={2} style={{ fontSize: big ? 20 : 16, lineHeight: big ? 25 : 20, fontWeight: "800", color: ink }}>
            {title}
          </Text>
          {subtitle ? (
            <Text numberOfLines={2} style={{ marginTop: 4, fontSize: big ? 12 : 11, color: ink, opacity: 0.8 }}>
              {subtitle}
            </Text>
          ) : null}
          <Button text={buttonText} light={dark} />
        </View>
      </View>
    );
  }
  return (
    <View style={[styles.box, { width, height }]}>
      <Picture src={image} fit="cover" style={{ width, height }} />
      {title || subtitle || buttonText ? (
        <LinearGradient colors={["transparent", "rgba(0,0,0,0.8)"]} style={styles.photoText}>
          {title ? (
            <Text numberOfLines={2} style={{ fontSize: big ? 18 : 16, fontWeight: "800", lineHeight: 22, color: "#ffffff" }}>
              {title}
            </Text>
          ) : null}
          {subtitle ? (
            <Text numberOfLines={2} style={{ fontSize: 12, color: "rgba(255,255,255,0.85)" }}>
              {subtitle}
            </Text>
          ) : null}
          <Button text={buttonText} light />
        </LinearGradient>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: 16, overflow: "hidden" },
  button: { marginTop: 10, maxWidth: "100%", alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 2, borderRadius: 999, paddingLeft: 14, paddingRight: 10, paddingVertical: 6 },
  glow: { position: "absolute", backgroundColor: "rgba(255,255,255,0.45)" },
  pictureCard: { position: "absolute", borderRadius: 16, backgroundColor: "#ffffff", padding: 8, overflow: "hidden" },
  cardText: { position: "absolute", left: 0, top: 0, bottom: 0, width: "58%", justifyContent: "center", padding: 16 },
  photoText: { position: "absolute", left: 0, right: 0, bottom: 0, padding: 16, paddingTop: 48 },
});
