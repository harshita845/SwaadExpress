// One banner as the admin set it up (web: Grocery/shared/BannerCard.jsx).
import { LinearGradient } from "expo-linear-gradient";
import { ChevronRight } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import Text from "../ui/Text";
import { GoldFill, INK, Picture, inkOn } from "./ui";

function Button({ text }) {
  if (!text) return null;
  return (
    <View style={[styles.button, { backgroundColor: "#ffffff" }]}>
      <Text numberOfLines={1} style={{ flexShrink: 1, fontSize: 12, fontWeight: "800", color: INK }}>
        {text}
      </Text>
      <ChevronRight size={14} color={INK} />
    </View>
  );
}

/** Static banner card matching web Grocery/shared/BannerCard.jsx. */
export default function BannerCard({ banner, width, big }) {
  const { style, image, title, subtitle, buttonText, backgroundColor } = banner;
  const height = width / 2;
  if (style === "card") {
    const ink = inkOn(backgroundColor);
    const dark = ink === "#FFFFFF";
    const arcSize = height * 1.48;
    return (
      <View style={[styles.box, { width, height, backgroundColor: backgroundColor || undefined }]}>
        {backgroundColor ? null : <GoldFill />}
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            right: -width * 0.1,
            top: (height - arcSize) / 2,
            width: arcSize,
            height: arcSize,
            borderRadius: arcSize / 2,
            backgroundColor: dark ? "rgba(255,255,255,0.1)" : "rgba(255,255,255,0.35)",
          }}
        />
        {image ? (
          <View style={[{ position: "absolute", right: width * 0.05, top: height * 0.11, width: width * 0.36, height: height * 0.78 }, !dark && { mixBlendMode: "multiply" }]}>
            <Picture src={image} style={{ flex: 1, backgroundColor: "transparent" }} />
          </View>
        ) : null}
        <View style={styles.cardText}>
          <Text numberOfLines={2} style={{ fontSize: big ? 20 : 16, lineHeight: big ? 28 : 24, fontWeight: "800", color: ink }}>
            {title}
          </Text>
          {subtitle ? (
            <Text numberOfLines={2} style={{ marginTop: 4, fontSize: big ? 12 : 11, fontWeight: "500", color: dark ? "#F3D27A" : ink, opacity: dark ? 1 : 0.8 }}>
              {subtitle}
            </Text>
          ) : null}
          <Button text={buttonText} />
        </View>
      </View>
    );
  }
  return (
    <View style={[styles.box, { width, height }]}>
      <Picture src={image} fit="cover" width={width} style={{ width, height }} />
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
          <Button text={buttonText} />
        </LinearGradient>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: 16, overflow: "hidden" },
  button: { marginTop: 12, maxWidth: "100%", alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 2, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 6, shadowColor: "#17130B", shadowOpacity: 0.1, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  cardText: { position: "absolute", left: 0, top: 0, bottom: 0, width: "56%", justifyContent: "center", padding: 16, paddingRight: 10 },
  photoText: { position: "absolute", left: 0, right: 0, bottom: 0, padding: 16, paddingTop: 48 },
});
