import { createContext, useContext } from "react";
import { Text as RNText, StyleSheet } from "react-native";
import { useTheme } from "../../theme/ThemeContext";
import { fontFamilyByWeight, fontSize, headingFontByWeight, poppinsByWeight } from "../../theme/tokens";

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
  const flat = StyleSheet.flatten(style) || {};
  const weight = String(flat.fontWeight || (heading ? "700" : "400"));
  const isHeading = heading || scope === "heading";
  let font;
  if (flat.fontFamily) {
    font = { fontFamily: flat.fontFamily, fontWeight: undefined };
  } else {
    const family = familyFor(weight, isHeading, scope);
    font = { fontFamily: family, fontWeight: undefined };
    if (family.startsWith("Sora") && flat.letterSpacing === undefined) {
      font.letterSpacing = (flat.fontSize || fontSize.sm) * SORA_SPACING;
    }
  }
  return (
    <RNText {...props} style={[{ color: colors.text, fontSize: fontSize.sm }, flat, font]}>
      {children}
    </RNText>
  );
}
