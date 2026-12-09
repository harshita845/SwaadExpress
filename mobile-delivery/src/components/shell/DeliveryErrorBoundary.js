// DeliveryV2/components/DeliveryErrorBoundary: an unhandled render error shows a card instead of a
// blank screen. Exported as `ErrorBoundary` from the root and (app) layouts (Expo Router passes
// {error, retry}). "Try again" re-renders the route; "Reload app" reloads the JS bundle (web:
// window.location.reload()).
// It may render above the providers (when the root layout itself failed), so it uses no context:
// plain RN Text with the delivery fonts (Sora heading, Poppins body - the page has no font class).
import { reloadAppAsync } from "expo";
import { useEffect } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

export default function DeliveryErrorBoundary({ error, retry }) {
  useEffect(() => {
    console.error("[DeliveryPanel] Unhandled UI error:", error);
  }, [error]);

  return (
    <View style={styles.page}>
      <View style={styles.card}>
        <Text style={styles.title}>Delivery panel could not load</Text>
        <Text style={styles.body}>Your delivery data is safe. Please retry the screen.</Text>
        <Pressable onPress={() => retry?.()} style={({ pressed }) => [styles.btn, styles.primary, pressed && styles.pressed]}>
          <Text style={[styles.btnText, { color: "#ffffff" }]}>Try again</Text>
        </Pressable>
        <Pressable
          onPress={() => reloadAppAsync().catch(() => retry?.())}
          style={({ pressed }) => [styles.btn, styles.secondary, pressed && styles.pressed]}
        >
          <Text style={[styles.btnText, { color: "#364153" }]}>Reload app</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // flex min-h-screen items-center justify-center bg-[#f8f9fa] px-6 text-center
  page: { flex: 1, backgroundColor: "#f8f9fa", alignItems: "center", justifyContent: "center", paddingHorizontal: 24 },
  // w-full max-w-sm rounded-3xl bg-white p-7 shadow-xl (+ theme rounded-3xl border/shadow)
  card: {
    width: "100%",
    maxWidth: 384,
    borderRadius: 24,
    backgroundColor: "#ffffff",
    padding: 28,
    borderWidth: 1,
    borderColor: "#ECE5D3",
    boxShadow: "0px 10px 28px -18px rgba(17,39,67,0.24)",
  },
  // text-xl font-black text-gray-950 (Sora)
  title: { fontSize: 20, lineHeight: 28, fontFamily: "Sora_700Bold", letterSpacing: 0.2, color: "#030712", textAlign: "center" },
  // mt-2 text-sm font-medium text-gray-500
  body: { marginTop: 8, fontSize: 14, lineHeight: 20, fontFamily: "Poppins_500Medium", color: "#6a7282", textAlign: "center" },
  // w-full rounded-2xl px-4 py-3 text-sm font-bold
  btn: { width: "100%", borderRadius: 16, paddingHorizontal: 16, paddingVertical: 12, alignItems: "center" },
  primary: { marginTop: 24, backgroundColor: "#030712" },
  secondary: { marginTop: 12, backgroundColor: "#f3f4f6" },
  btnText: { fontSize: 14, lineHeight: 20, fontFamily: "Poppins_700Bold" },
  pressed: { transform: [{ scale: 0.97 }] },
});
