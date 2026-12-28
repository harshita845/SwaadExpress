// Every colour, size and font of the app, from Frontend/src/shared/styles/global.css (light theme)
// and the Tailwind classes the seller pages use. Tailwind's slate, red, green and amber steps are
// written out as hex.
export const gold = {
  50: "#FBF7EB", 100: "#F6EDCF", 200: "#EEDBA0", 300: "#E6C35C", 400: "#D4AF37",
  500: "#B8902A", 600: "#8C6914", 700: "#7A5C12", 800: "#5E4710", 900: "#43330D", 950: "#261C06",
};
export const slate = { 50: "#F8FAFC", 100: "#F1F5F9", 200: "#E2E8F0", 300: "#CBD5E1", 400: "#94A3B8", 500: "#64748B", 600: "#475569", 700: "#334155", 800: "#1E293B", 900: "#0F172A" };
export const red = { 50: "#FEF2F2", 200: "#FECACA", 600: "#DC2626", 700: "#B91C1C" };
export const green = { 50: "#F0FDF4", 200: "#BBF7D0", 600: "#16A34A", 700: "#15803D", 800: "#166534" };
export const amber = { 50: "#FFFBEB", 200: "#FDE68A", 800: "#92400E", 900: "#78350F" };
export const bronze = { 100: "#EDE3D1", 200: "#DCC8A6", 700: "#5A421F" };

/** --gold-gradient, as the props of a LinearGradient. */
export const goldGradient = { colors: ["#FDF1C2", "#F7DF8D", "#EDD06B"], locations: [0, 0.45, 1], start: { x: 0, y: 0 }, end: { x: 1, y: 1 } };

export const colors = {
  primary: "#8C6914",
  primaryText: "#FFFFFF",
  ink: "#0B0B0B",
  page: "#FAF7EE", // seller panel background
  card: "#FFFFFF",
  border: "#ECE5D3",
  input: "#E6DEC8",
  text: slate[900],
  muted: slate[500],
  danger: "#DC2626",
  shell: "#0F0C07", // header, drawer and bottom bar
  shellAccent: "#F3D27A",
  shellLine: "rgba(212,175,55,0.25)",
  overlay: "rgba(0,0,0,0.5)",
};

/** --radius: 0.625rem; rounded-lg = 10, rounded-xl = 14, rounded-md = 8. */
export const radius = { md: 8, lg: 10, xl: 14, full: 999 };

// The website loads Poppins 400-800 and Outfit up to 800 only (index.html), so font-black (900) is drawn
// in 800 there.
export const fonts = {
  400: "Poppins_400Regular",
  500: "Poppins_500Medium",
  600: "Poppins_600SemiBold",
  700: "Poppins_700Bold",
  800: "Poppins_800ExtraBold",
  900: "Poppins_800ExtraBold",
  outfit: "Outfit_800ExtraBold",
};

/** shadow-sm */
export const shadow = { shadowColor: "#000", shadowOpacity: 0.05, shadowRadius: 2, shadowOffset: { width: 0, height: 1 }, elevation: 1 };
export const shadowLg = { shadowColor: "#000", shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 6 };
