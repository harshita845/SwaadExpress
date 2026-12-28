import { Text as RNText, StyleSheet } from "react-native";
import LowLineText, { missingBelow } from "./LowLineText";
import { colors, fonts } from "./theme";

// Tailwind's line height for each text size; other sizes take the page's 1.5.
const LINE = { 12: 16, 14: 20, 16: 24, 18: 28, 20: 28, 24: 32, 30: 36 };

/**
 * Text in Poppins. Android does not make custom fonts bold from fontWeight, so `weight` picks the
 * font file. size/weight/color are the Tailwind text-* classes of the web.
 */
export default function Text({ size = 14, weight = 400, color = colors.text, align, style, children, ...props }) {
  const flat = StyleSheet.flatten(style) || {};
  const family = flat.fontFamily || fonts[flat.fontWeight || weight] || fonts[400];
  const base = { fontSize: size, lineHeight: LINE[size] || size * 1.5, color, textAlign: align };
  const all = [base, style, { fontFamily: family, fontWeight: undefined }];
  const line = flat.lineHeight ?? base.lineHeight;
  const missing = missingBelow(children, flat, flat.fontSize ?? size, line);
  if (missing) {
    return (
      <LowLineText {...props} missing={missing} line={line} flat={flat} style={all}>
        {children}
      </LowLineText>
    );
  }
  return (
    <RNText {...props} style={all}>
      {children}
    </RNText>
  );
}
