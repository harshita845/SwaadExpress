// The web's sonner toasts: top of the screen, below the header on phones, a few seconds each.
import { CheckCircle2, Info, XCircle } from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { shadowLg } from "./theme";

// sonner sets its own font stack on the web (ui-sans-serif, system-ui, ...): toasts use the phone's own
// font, not the app's. Hence RN's Text here, with fontWeight working as usual.

let push = null;
let nextId = 1;
const show = (kind, title, options = {}) => push?.({ id: nextId++, kind, title: String(title || ""), description: options.description || "" });
export const toast = {
  success: (title, options) => show("success", title, options),
  error: (title, options) => show("error", title, options),
  info: (title, options) => show("info", title, options),
};

const ICON = { success: CheckCircle2, error: XCircle, info: Info };
// sonner's richColors, as in the website's <Toaster richColors />
const RICH = {
  default: { bg: "#ffffff", border: "#ededed", fg: "#171717" },
  loading: { bg: "#ffffff", border: "#ededed", fg: "#171717" },
  success: { bg: "#ecfdf3", border: "#bffcd9", fg: "#008a2e" },
  error: { bg: "#fff0f0", border: "#ffe0e1", fg: "#e60000" },
  info: { bg: "#f0f8ff", border: "#d3e0fd", fg: "#0973dc" },
  warning: { bg: "#fffcf0", border: "#fdf5d3", fg: "#dc7609" },
};

function Item({ item, onDone }) {
  const [fade] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(fade, { toValue: 1, duration: 160, useNativeDriver: true }).start();
    const timer = setTimeout(() => Animated.timing(fade, { toValue: 0, duration: 160, useNativeDriver: true }).start(() => onDone(item.id)), 4000);
    return () => clearTimeout(timer);
  }, [fade, item.id, onDone]);
  const Icon = ICON[item.kind];
  const c = RICH[item.kind];
  return (
    <Animated.View style={{ opacity: fade, transform: [{ translateY: fade.interpolate({ inputRange: [0, 1], outputRange: [-8, 0] }) }] }}>
      <Pressable onPress={() => onDone(item.id)} style={[styles.toast, { backgroundColor: c.bg, borderColor: c.border }]} accessibilityRole="alert">
        <Icon size={18} color={c.fg} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: c.fg }]}>{item.title}</Text>
          {item.description ? <Text style={[styles.desc, { color: c.fg }]}>{item.description}</Text> : null}
        </View>
      </Pressable>
    </Animated.View>
  );
}

/** Mounted once by the root layout. `offset` keeps toasts below the panel header (web: 64px). */
export function ToastHost() {
  const [items, setItems] = useState([]);
  const insets = useSafeAreaInsets();
  const done = useCallback((id) => setItems((list) => list.filter((i) => i.id !== id)), []);
  useEffect(() => {
    push = (item) => setItems((list) => [...list.slice(-2), item]);
    return () => {
      push = null;
    };
  }, []);
  if (!items.length) return null;
  return (
    <View pointerEvents="box-none" style={[styles.host, { top: insets.top + 64 }]}>
      {items.map((item) => <Item key={item.id} item={item} onDone={done} />)}
    </View>
  );
}

const styles = StyleSheet.create({
  host: { position: "absolute", left: 16, right: 16, gap: 8, zIndex: 1000, elevation: 1000 },
  toast: { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 8, borderWidth: 1, paddingHorizontal: 16, paddingVertical: 14, ...shadowLg },
  title: { fontSize: 13, lineHeight: 19.5, fontWeight: "500" },
  desc: { fontSize: 13, lineHeight: 19.5, marginTop: 2, opacity: 0.9 },
});
