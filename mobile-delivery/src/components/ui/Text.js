import { Children, createContext, useContext } from "react";
import { Text as RNText, StyleSheet } from "react-native";
import { useTheme } from "../../theme/ThemeContext";
import { fontFamilyByWeight, fontSize, headingFontByWeight, nunitoExtraBold, poppinsByWeight } from "../../theme/tokens";
import LowLineText, { missingBelow } from "./LowLineText";

// Delivery fonts, as the live web app renders them:
// - Body text is Poppins. deliveryTheme.css sets Nunito Sans on .delivery-v2-theme, but its later
//   `.delivery-v2-theme, .delivery-v2-theme * {font-family: inherit}` overrides that, so every page
//   inherits :root's Poppins (also the live GET /app-config/delivery_app fontFamily).
// - Pages whose root carries font-poppins / font-['Poppins'] are remapped to Nunito Sans by the theme
//   (login, OTP, pocket and its sub-pages, profile, profile details, history, help tickets). Their
//   route files wrap the screen in withFontScope(Screen, "nunito").
// - h1-h4, .font-black and .font-extrabold are Sora (letter-spacing .01em) everywhere.
// Only the weights the web loads exist (see theme/tokens), so weights resolve to the nearest face.
// FontScope family: "poppins" (default), "nunito", or "heading" (renders a subtree as headings).
const FontScopeContext = createContext("poppins");
// True inside a Text: nested spans take the paragraph's line height instead of getting their own.
const InsideTextContext = createContext(false);

// Tailwind's line height for each text size; other sizes take the page's 1.5. Used when a style gives no
// lineHeight, so a line is as high as on the website (each font's own line height differs from it).
const TW_LINE_HEIGHT = { 12: 16, 14: 20, 16: 24, 18: 28, 20: 28, 24: 32, 30: 36, 36: 40, 48: 48, 60: 60, 72: 72 };
export function defaultLineHeight(size) {
  const n = Number(size) || 14;
  return TW_LINE_HEIGHT[n] ?? n * 1.5;
}

export function FontScope({ family, children }) {
  return <FontScopeContext.Provider value={family}>{children}</FontScopeContext.Provider>;
}

/** The font family of the current subtree ("poppins" | "nunito" | "heading"). */
export function useFontScope() {
  return useContext(FontScopeContext);
}

/** A screen component rendered inside a FontScope (for route files). */
export function withFontScope(Screen, family) {
  function ScopedScreen(props) {
    return (
      <FontScope family={family}>
        <Screen {...props} />
      </FontScope>
    );
  }
  ScopedScreen.displayName = `withFontScope(${Screen.displayName || Screen.name || "Screen"})`;
  return ScopedScreen;
}

function familyFor(weight, heading, scope) {
  const w = String(weight || "400");
  if (heading) return headingFontByWeight[w] || headingFontByWeight.default;
  if (scope === "nunito") return fontFamilyByWeight[w] || fontFamilyByWeight["400"];
  return poppinsByWeight[w] || poppinsByWeight["400"];
}

const SORA_SPACING = 0.01; // em

// Sora has no ₹. The website's theme then takes its next font, Nunito Sans; Android would take its own
// thin system font.
function withRupeeSign(children, weight) {
  const fontFamily = weight === "800" || weight === "900" ? nunitoExtraBold : fontFamilyByWeight[weight] || fontFamilyByWeight["700"];
  return Children.map(children, (child) =>
    typeof child === "string" && child.includes("₹")
      ? child.split(/(₹)/).map((part, i) => (part === "₹" ? <RNText key={i} style={{ fontFamily }}>₹</RNText> : part))
      : child,
  );
}

// Font style for TextInputs and other non-Text elements in the current scope.
export function useScopedFont(weight = "400") {
  const scope = useContext(FontScopeContext);
  return { fontFamily: familyFor(weight, scope === "heading", scope) };
}

/**
 * App-wide Text: the delivery font at the right weight (Android ignores fontWeight with custom fonts)
 * and the theme's text color by default. Body is text-sm (14px).
 * Props: heading (h1-h4 -> Sora). fontWeight "800"/"900" (font-extrabold / font-black) -> Sora too.
 */
export default function Text({ style, heading = false, children, ...props }) {
  const { colors } = useTheme();
  const scope = useContext(FontScopeContext);
  const nested = useContext(InsideTextContext);
  const flat = StyleSheet.flatten(style) || {};
  const weight = String(flat.fontWeight || (heading ? "700" : "400"));
  const isHeading = heading || scope === "heading";
  let font;
  if (flat.fontFamily) {
    font = { fontFamily: flat.fontFamily, fontWeight: undefined };
  } else {
    const family = familyFor(weight, isHeading, scope);
    // The website has no slanted font file and sets font-synthesis: none, so `italic` text is upright
    // there. Android would slant it.
    font = { fontFamily: family, fontWeight: undefined, fontStyle: "normal" };
    // The theme's rule wins over the tracking classes on the website, so it does here.
    if (family.startsWith("Sora")) {
      font.letterSpacing = (flat.fontSize || fontSize.sm) * SORA_SPACING;
    }
  }
  const size = flat.fontSize ?? fontSize.sm;
  const base = nested
    ? { color: colors.text, fontSize: fontSize.sm }
    : { color: colors.text, fontSize: fontSize.sm, lineHeight: defaultLineHeight(size) };
  const letters = font.fontFamily.startsWith("Sora") ? withRupeeSign(children, weight) : children;
  const plain = nested || typeof children === "string" || typeof children === "number";
  const content = plain ? letters : <InsideTextContext.Provider value>{letters}</InsideTextContext.Provider>;
  const line = flat.lineHeight ?? base.lineHeight;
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
