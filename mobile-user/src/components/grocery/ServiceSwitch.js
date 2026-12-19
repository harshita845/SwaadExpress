// The Food | Grocery switch (web: Grocery/user/ServiceSwitch.jsx). On food screens it shows
// nothing while grocery is switched off in the admin settings, so food looks exactly as before.
import { router } from "expo-router";
import { ShoppingBasket, UtensilsCrossed } from "lucide-react-native";
import { Pressable, StyleSheet, View } from "react-native";
import Text from "../ui/Text";
import { GoldFill, INK } from "./ui";
import { useGrocerySettings } from "./settings";

/**
 * side: the app the screen belongs to ("food" or "grocery").
 * labels: "always" shows the words; "icons" shows only the icons (the web's "wide" at phone width).
 */
export default function ServiceSwitch({ side, foodPath = "/", groceryPath = "/grocery", labels = "always", style }) {
  const settings = useGrocerySettings();
  if (side === "food" && !settings?.isEnabled) return null;
  const options = [
    ["food", "Food", foodPath, UtensilsCrossed],
    ["grocery", "Grocery", groceryPath, ShoppingBasket],
  ];
  return (
    <View style={[styles.wrap, style]} accessibilityRole="tablist" accessibilityLabel="Food or grocery">
      {options.map(([key, label, path, Icon]) => {
        const on = side === key;
        return (
          <Pressable
            key={key}
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityState={{ selected: on }}
            onPress={() => {
              if (!on) router.navigate(path);
            }}
            style={[styles.option, labels === "icons" && styles.iconOnly]}
          >
            {on ? <GoldFill radius={999} /> : null}
            <Icon size={16} strokeWidth={2.3} color={on ? INK : "#e5e5e5"} />
            {labels === "icons" ? null : <Text style={[styles.label, { color: on ? INK : "#e5e5e5" }]}>{label}</Text>}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: "row",
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(212,175,55,0.4)",
    backgroundColor: "rgba(11,11,11,0.8)",
    padding: 4,
  },
  option: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    overflow: "hidden",
  },
  iconOnly: { flex: 0, paddingHorizontal: 12 },
  label: { fontSize: 13, fontWeight: "700" },
});
