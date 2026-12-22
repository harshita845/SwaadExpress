// "Ring for new orders even when the app is closed" checklist. Reuses the same pattern as
// mobile-delivery and mobile-restaurant: notifications, "Display over other apps", battery
// "Unrestricted", and on Xiaomi/Oppo/Vivo/... phones "Autostart". Shown after login for approved
// shops while something is missing; re-checked whenever the app comes back to the foreground.
import * as Notifications from "expo-notifications";
import { useCallback, useEffect, useState } from "react";
import { AppState, Modal, Pressable, StyleSheet, View } from "react-native";
import {
  canDrawOverlays,
  isIgnoringBatteryOptimizations,
  isOrderAlertSupported,
  needsAutostart,
  openAutostartSettings,
  openBatterySettings,
  openNotificationSettings,
  openOverlaySettings,
} from "../../modules/order-alert";
import { store } from "../storage";
import { Text } from "../ui";
import { colors, fonts, green, slate } from "../ui/theme";

const AUTOSTART_KEY = "seller_order_alert_autostart_opened";

async function readStatus() {
  let notifications = true;
  try {
    notifications = (await Notifications.getPermissionsAsync()).status === "granted";
  } catch {
    // keep true so we do not falsely block or misreport if notifications API is unavailable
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
      hint: "So new grocery orders show on your phone",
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
          <Text size={20} weight={700} color={slate[900]}>Never miss an order</Text>
          <Text size={14} color={slate[500]} style={{ marginTop: 4, marginBottom: 14 }}>
            Turn these on so SwaadExpress Seller rings for new orders even when the app is closed.
          </Text>
          {rows.map((row) => (
            <View key={row.key} style={styles.row}>
              <View style={[styles.dot, row.done && styles.dotDone]}>
                <Text size={13} weight={700} color="#FFFFFF">{row.done ? "✓" : ""}</Text>
              </View>
              <View style={styles.rowText}>
                <Text size={15} weight={600} color={slate[900]}>{row.title}</Text>
                <Text size={12} color={slate[500]} style={{ marginTop: 1 }}>{row.hint}</Text>
              </View>
              {row.done ? (
                <Text size={14} weight={600} color={green[600]} style={{ paddingHorizontal: 8 }}>On</Text>
              ) : (
                <Pressable style={styles.allow} onPress={row.onPress} accessibilityRole="button">
                  <Text size={14} weight={600} color="#FFFFFF" style={{ fontFamily: fonts[600] }}>Allow</Text>
                </Pressable>
              )}
            </View>
          ))}
          <Pressable style={styles.later} onPress={() => setDismissed(true)} accessibilityRole="button">
            <Text size={15} weight={500} color={slate[500]}>Later</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: "flex-end" },
  card: {
    backgroundColor: colors.card,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 22,
    paddingTop: 24,
    paddingBottom: 28,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  dot: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: colors.input,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  dotDone: { backgroundColor: green[600], borderColor: green[600] },
  rowText: { flex: 1, paddingRight: 10 },
  allow: { backgroundColor: colors.primary, borderRadius: 12, paddingHorizontal: 18, paddingVertical: 9 },
  later: { alignSelf: "center", marginTop: 16, paddingHorizontal: 24, paddingVertical: 8 },
});
