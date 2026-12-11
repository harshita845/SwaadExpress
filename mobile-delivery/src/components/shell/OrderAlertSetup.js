// "Ring for new orders even when the app is closed" checklist. The native ring (modules/order-alert)
// needs: notifications on, "Display over other apps" (the order card over any screen), battery
// "Unrestricted", and on Xiaomi/Oppo/Vivo/... phones "Autostart" (otherwise a closed app never gets
// pushes). Shown after login while something is missing; re-checked whenever the app comes back.
import * as Notifications from "expo-notifications";
import { useCallback, useEffect, useState } from "react";
import { AppState, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import {
  canDrawOverlays,
  isIgnoringBatteryOptimizations,
  isOrderAlertSupported,
  needsAutostart,
  openAutostartSettings,
  openBatterySettings,
  openNotificationSettings,
  openOverlaySettings,
} from "../../../modules/order-alert";
import { store } from "../../storage";

const AUTOSTART_KEY = "swaadexpress_order_alert_autostart_opened";
const GOLD = "#8C6914";

async function readStatus() {
  let notifications = true;
  try {
    notifications = (await Notifications.getPermissionsAsync()).status === "granted";
  } catch {
    // keep true
  }
  const autostartNeeded = needsAutostart();
  const autostartOpened = autostartNeeded ? Boolean(await store.get(AUTOSTART_KEY, false)) : true;
  return {
    notifications,
    overlay: canDrawOverlays(),
    battery: isIgnoringBatteryOptimizations(),
    autostartNeeded,
    autostart: autostartOpened,
  };
}

export default function OrderAlertSetup() {
  const [status, setStatus] = useState(null);
  const [dismissed, setDismissed] = useState(false);
  const supported = isOrderAlertSupported();

  const refresh = useCallback(() => {
    if (!supported) return;
    readStatus().then(setStatus).catch(() => {});
  }, [supported]);

  useEffect(() => {
    refresh();
    const sub = AppState.addEventListener("change", (next) => {
      if (next === "active") refresh();
    });
    return () => sub.remove();
  }, [refresh]);

  if (!supported || !status || dismissed) return null;
  const allSet = status.notifications && status.overlay && status.battery && status.autostart;
  if (allSet) return null;

  const rows = [
    {
      key: "notifications",
      done: status.notifications,
      title: "Allow notifications",
      hint: "So new orders show on your phone",
      onPress: async () => {
        const res = await Notifications.requestPermissionsAsync().catch(() => null);
        if (res?.status !== "granted") openNotificationSettings();
        refresh();
      },
    },
    {
      key: "overlay",
      done: status.overlay,
      title: "Display over other apps",
      hint: "Shows the new-order card on top of any screen",
      onPress: openOverlaySettings,
    },
    {
      key: "battery",
      done: status.battery,
      title: "Battery: Unrestricted",
      hint: "Keeps order alerts working when the app is closed",
      onPress: openBatterySettings,
    },
    ...(status.autostartNeeded
      ? [
          {
            key: "autostart",
            done: status.autostart,
            title: "Turn on Autostart",
            hint: "Your phone stops closed apps from ringing unless this is on",
            onPress: async () => {
              await store.set(AUTOSTART_KEY, true);
              openAutostartSettings();
              refresh();
            },
          },
        ]
      : []),
  ];

  return (
    <Modal transparent animationType="fade" visible onRequestClose={() => setDismissed(true)}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title}>Never miss an order</Text>
          <Text style={styles.subtitle}>
            Turn these on so SwaadExpress rings for new orders even when the app is closed.
          </Text>
          {rows.map((row) => (
            <View key={row.key} style={styles.row}>
              <View style={[styles.dot, row.done && styles.dotDone]}>
                <Text style={styles.dotText}>{row.done ? "✓" : ""}</Text>
              </View>
              <View style={styles.rowText}>
                <Text style={styles.rowTitle}>{row.title}</Text>
                <Text style={styles.rowHint}>{row.hint}</Text>
              </View>
              {row.done ? (
                <Text style={styles.doneLabel}>On</Text>
              ) : (
                <Pressable style={styles.allow} onPress={row.onPress} accessibilityRole="button">
                  <Text style={styles.allowText}>Allow</Text>
                </Pressable>
              )}
            </View>
          ))}
          <Pressable style={styles.later} onPress={() => setDismissed(true)} accessibilityRole="button">
            <Text style={styles.laterText}>Later</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.55)", justifyContent: "flex-end" },
  card: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 22,
    paddingTop: 24,
    paddingBottom: 28,
  },
  title: { fontFamily: "Poppins_700Bold", fontSize: 20, color: "#111827" },
  subtitle: { fontFamily: "Poppins_400Regular", fontSize: 14, color: "#6B7280", marginTop: 4, marginBottom: 14 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#ECE5D3",
  },
  dot: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: "#E6DEC8",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  dotDone: { backgroundColor: "#0E8F63", borderColor: "#0E8F63" },
  dotText: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
  rowText: { flex: 1, paddingRight: 10 },
  rowTitle: { fontFamily: "Poppins_600SemiBold", fontSize: 15, color: "#111827" },
  rowHint: { fontFamily: "Poppins_400Regular", fontSize: 12, color: "#6B7280", marginTop: 1 },
  allow: { backgroundColor: GOLD, borderRadius: 12, paddingHorizontal: 18, paddingVertical: 9 },
  allowText: { fontFamily: "Poppins_600SemiBold", fontSize: 14, color: "#FFFFFF" },
  doneLabel: { fontFamily: "Poppins_600SemiBold", fontSize: 14, color: "#0E8F63", paddingHorizontal: 8 },
  later: { alignSelf: "center", marginTop: 16, paddingHorizontal: 24, paddingVertical: 8 },
  laterText: { fontFamily: "Poppins_500Medium", fontSize: 15, color: "#6B7280" },
});
