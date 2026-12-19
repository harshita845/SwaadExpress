// The web's sonner toasts: top of the screen, below the header on phones, a few seconds each.
import { CheckCircle2, Info, XCircle } from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import { Animated, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Text from "./Text";
import { colors, green, red, shadowLg, slate } from "./theme";

let push = null;
let nextId = 1;
const show = (kind, title, options = {}) => push?.({ id: nextId++, kind, title: String(title || ""), description: options.description || "" });
export const toast = {
  success: (title, options) => show("success", title, options),
  error: (title, options) => show("error", title, options),
  info: (title, options) => show("info", title, options),
};

const ICON = { success: [CheckCircle2, green[600]], error: [XCircle, red[600]], info: [Info, slate[600]] };

function Item({ item, onDone }) {
  const [fade] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(fade, { toValue: 1, duration: 160, useNativeDriver: true }).start();
    const timer = setTimeout(() => Animated.timing(fade, { toValue: 0, duration: 160, useNativeDriver: true }).start(() => onDone(item.id)), 4000);
    return () => clearTimeout(timer);
  }, [fade, item.id, onDone]);
  const [Icon, tint] = ICON[item.kind];
  return (
    <Animated.View style={{ opacity: fade, transform: [{ translateY: fade.interpolate({ inputRange: [0, 1], outputRange: [-8, 0] }) }] }}>
      <Pressable onPress={() => onDone(item.id)} style={styles.toast} accessibilityRole="alert">
        <Icon size={18} color={tint} />
        <View style={{ flex: 1 }}>
          <Text size={13} weight={600}>{item.title}</Text>
          {item.description ? <Text size={12} color={slate[600]}>{item.description}</Text> : null}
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
  toast: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: colors.card, borderRadius: 10, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 14, paddingVertical: 12, ...shadowLg },
});
