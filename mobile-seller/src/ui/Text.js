import { Text as RNText, StyleSheet } from "react-native";
import { colors, fonts } from "./theme";

/**
 * Text in Poppins. Android does not make custom fonts bold from fontWeight, so `weight` picks the
 * font file. size/weight/color are the Tailwind text-* classes of the web.
 */
export default function Text({ size = 14, weight = 400, color = colors.text, align, style, children, ...props }) {
  const flat = StyleSheet.flatten(style) || {};
  const family = flat.fontFamily || fonts[flat.fontWeight || weight] || fonts[400];
  return (
    <RNText
      {...props}
      style={[{ fontSize: size, lineHeight: Math.round(size * 1.45), color, textAlign: align }, style, { fontFamily: family, fontWeight: undefined }]}
    >
      {children}
    </RNText>
  );
}
