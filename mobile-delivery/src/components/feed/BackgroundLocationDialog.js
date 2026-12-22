// Native-only step (user decision A: location keeps running in the background while online). Before
// tracking starts, explain why "Allow all the time" is needed, then ask; "Not now" still goes online
// (updates then run only while the app is open). Android 11+ opens the app's location settings.
import { MapPin } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { useTheme } from "../../theme/ThemeContext";
import { tw } from "../../theme/tokens";
import Button from "../ui/Button";
import { Dialog } from "../ui/Sheet";
import Text from "../ui/Text";

export default function BackgroundLocationDialog({ visible, onAllow, onSkip }) {
  const { colors } = useTheme();
  return (
    <Dialog visible={visible} onClose={onSkip}>
      <View style={[styles.icon, { backgroundColor: colors.primarySoft }]}>
        <MapPin size={24} color={colors.primary} />
      </View>
      <Text heading style={styles.title}>
        Location access disclosure
      </Text>
      <Text style={styles.body}>
        SwaadExpress Delivery collects location data to match you with nearby delivery orders and enable live order
        tracking for customers, even when the app is closed or not in use while you are online.
      </Text>
      <Text style={styles.body}>
        On the next screen, please allow location access and choose &quot;Allow all the time&quot; in location settings
        so tracking continues during active deliveries. A &quot;You&apos;re online&quot; notification is shown while
        sharing, and tracking stops when you go offline.
      </Text>
      <View style={styles.row}>
        <Button variant="outline" onPress={onSkip} title="Not now" />
        <Button onPress={onAllow} title="Accept & Continue" />
      </View>
    </Dialog>
  );
}

const styles = StyleSheet.create({
  icon: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", marginBottom: 12 },
  title: { fontSize: 18, color: tw.gray900, marginBottom: 8 },
  body: { fontSize: 14, color: tw.gray600, lineHeight: 20, marginBottom: 10 },
  row: { flexDirection: "row", justifyContent: "flex-end", gap: 8, marginTop: 6 },
});
