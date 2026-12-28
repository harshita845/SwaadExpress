import { createContext, useContext } from "react";
import { Text as RNText, StyleSheet } from "react-native";
import { useTheme } from "../../theme/ThemeContext";
import { fontFamilyByWeight, fontSize } from "../../theme/tokens";
import LowLineText, { missingBelow } from "./LowLineText";

// Which font family a page renders in on web. Food pages use Poppins (via
// --main-font-family under UserLayout); the auth module's login page falls back
// to the system font (Tailwind's ui-sans-serif = Roboto on Android) and public
// support uses Inter.
const FontScopeContext = createContext("poppins");
// True inside a Text: nested spans inherit the paragraph's size, color and line height, like an
// inline <span> on the web, unless their own style sets them.
const InsideTextContext = createContext(false);

// Tailwind v4 line heights of the standard text-* sizes (text-xs 16, text-sm 20, text-base 24,
// text-lg/xl 28, text-2xl 32, text-3xl 36, text-4xl 40, text-5xl+ 1). Arbitrary sizes such as
// text-[11px] inherit the page's line-height: 1.5. Used when a style gives no lineHeight, so text
// takes the same vertical space as on the web (RN's natural Poppins line height is taller).
const TW_LINE_HEIGHT = { 12: 16, 14: 20, 16: 24, 18: 28, 20: 28, 24: 32, 30: 36, 36: 40, 48: 48, 60: 60, 72: 72 };
export function defaultLineHeight(size) {
  const n = Number(size) || 14;
  return TW_LINE_HEIGHT[n] ?? Math.round(n * 1.5);
}

const INTER_BY_WEIGHT = {
  "400": "Inter_400Regular",
  normal: "Inter_400Regular",
  "500": "Inter_500Medium",
  "600": "Inter_600SemiBold",
  "700": "Inter_700Bold",
  bold: "Inter_700Bold",
};

export function FontScope({ family, children }) {
  return <FontScopeContext.Provider value={family}>{children}</FontScopeContext.Provider>;
}

// Font style for TextInputs and other non-Text elements in the current scope.
export function useScopedFont(weight = "400") {
  const scope = useContext(FontScopeContext);
  const w = String(weight);
  if (scope === "system") return { fontWeight: w };
  if (scope === "inter") return { fontFamily: INTER_BY_WEIGHT[w] || INTER_BY_WEIGHT["400"] };
  return { fontFamily: fontFamilyByWeight[w] || fontFamilyByWeight["400"] };
}

// App-wide Text: the page's font at the right weight (Android ignores fontWeight
// with custom fonts) and the theme's text color by default. Body is text-sm (14px).
export default function Text({ style, children, ...props }) {
  const { colors } = useTheme();
  const scope = useContext(FontScopeContext);
  const nested = useContext(InsideTextContext);
  const flat = StyleSheet.flatten(style) || {};
  const weight = String(flat.fontWeight || "400");
  let font;
  if (flat.fontFamily) {
    font = { fontFamily: flat.fontFamily, fontWeight: undefined };
    if (/^(Poppins|Inter)_/.test(flat.fontFamily)) font.fontStyle = "normal";
  } else if (scope === "system") {
    font = { fontWeight: weight };
  } else if (scope === "inter") {
    font = { fontFamily: INTER_BY_WEIGHT[weight] || INTER_BY_WEIGHT["400"], fontWeight: undefined, fontStyle: "normal" };
  } else {
    // The website has no slanted font file and sets font-synthesis: none, so `italic` text is upright
    // there. Android would slant it.
    font = { fontFamily: fontFamilyByWeight[weight] || fontFamilyByWeight["400"], fontWeight: undefined, fontStyle: "normal" };
  }
  const size = flat.fontSize ?? fontSize.sm;
  const base = nested ? null : { color: colors.text, fontSize: fontSize.sm, lineHeight: defaultLineHeight(size) };
  const plain = nested || typeof children === "string" || typeof children === "number";
  const content = plain ? children : <InsideTextContext.Provider value>{children}</InsideTextContext.Provider>;
  const line = flat.lineHeight ?? base?.lineHeight;
  const missing = nested ? 0 : missingBelow(children, flat, size, line);
  if (missing) {
    return (
      <LowLineText {...props} missing={missing} line={line} flat={flat} style={[base, flat, font]}>
        {content}
      </LowLineText>
    );
  }
  return (
    <RNText {...props} style={[base, flat, font]}>
      {content}
    </RNText>
  );
}
