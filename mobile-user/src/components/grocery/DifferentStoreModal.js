// Two-step modal shown when a customer tries to add a grocery item from a different store
// while their grocery cart already contains items from another store (web: Grocery/user/DifferentStoreModal.jsx).
import { AlertTriangle, Store } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import Text from "../ui/Text";
import { GButton, Sheet, usePalette } from "./ui";

function DifferentStoreContent({ conflict, busy, onContinue, onConfirm }) {
  const p = usePalette();
  const [confirming, setConfirming] = useState(false);
  const storeName = conflict.currentStoreName || "another store";

  if (!confirming) {
    return (
      <Sheet
        title="Different Store"
        onClose={onContinue}
        footer={
          <View style={styles.actions}>
            <GButton tone="line" title="Continue Shopping" onPress={onContinue} style={{ flex: 1 }} />
            <GButton title="Change Store" onPress={() => setConfirming(true)} style={{ flex: 1 }} />
          </View>
        }
      >
        <View style={styles.body}>
          <View style={[styles.iconWrap, { backgroundColor: p.isDark ? "rgba(140,105,20,0.2)" : "#F6EDCF" }]}>
            <Store size={28} color={p.gold} />
          </View>
          <Text style={{ fontSize: 16, lineHeight: 23, color: p.text, textAlign: "center" }}>
            Your cart already contains items from <Text style={{ fontWeight: "800", color: p.text }}>{storeName}</Text>.
          </Text>
          <Text style={{ marginTop: 8, fontSize: 14, lineHeight: 20, color: p.soft, textAlign: "center" }}>
            You can only order products from one store at a time. Choose products from {storeName} or change your store.
          </Text>
        </View>
      </Sheet>
    );
  }

  return (
    <Sheet
      title="Change Store?"
      onClose={busy ? () => {} : onContinue}
      footer={
        <View style={styles.actions}>
          <GButton tone="line" title="Cancel" disabled={busy} onPress={onContinue} style={{ flex: 1 }} />
          <GButton tone="danger" title="Change Store" busy={busy} onPress={onConfirm} style={{ flex: 1 }} />
        </View>
      }
    >
      <View style={styles.body}>
        <View style={[styles.iconWrap, { backgroundColor: p.isDark ? "rgba(127,29,29,0.4)" : "#fef2f2" }]}>
          <AlertTriangle size={28} color={p.red} />
        </View>
        <Text style={{ fontSize: 16, lineHeight: 23, color: p.text, textAlign: "center" }}>
          Your cart contains items from <Text style={{ fontWeight: "800", color: p.text }}>{storeName}</Text>.
        </Text>
        <Text style={{ marginTop: 8, fontSize: 14, lineHeight: 20, color: p.soft, textAlign: "center" }}>
          Changing the store will remove the current grocery cart items.
        </Text>
      </View>
    </Sheet>
  );
}

export default function DifferentStoreModal({ conflict, busy, onContinue, onConfirm }) {
  if (!conflict) return null;
  return (
    <DifferentStoreContent
      key={`${conflict.currentStoreId}-${conflict.productStoreId}-${conflict.pendingAction?.row?.variantId || "action"}`}
      conflict={conflict}
      busy={busy}
      onContinue={onContinue}
      onConfirm={onConfirm}
    />
  );
}

const styles = StyleSheet.create({
  body: { alignItems: "center", paddingVertical: 8 },
  iconWrap: { width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center", marginBottom: 16 },
  actions: { flexDirection: "row", gap: 10 },
});
