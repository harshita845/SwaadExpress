// Native only: what the app does with the rider's location, shown right before Android asks for it. The first
// sentence follows Google Play's wording for this text; keep "location", every use, and "closed or not in use".
// Only "Agree" counts: the back button, a tap outside and "Not now" all mean no.
import { MapPin } from "lucide-react-native";
import { Pressable, StyleSheet, View } from "react-native";
import { useTheme } from "../../theme/ThemeContext";
import { tw } from "../../theme/tokens";
import Button from "../ui/Button";
import { Dialog } from "../ui/Sheet";
import Text from "../ui/Text";

export default function LocationConsentDialog({ visible, onAgree, onDecline, onPrivacy }) {
  const { colors } = useTheme();
  return (
    <Dialog visible={visible} onClose={onDecline}>
      <View style={[styles.icon, { backgroundColor: colors.primarySoft }]}>
        <MapPin size={24} color={colors.primary} />
      </View>
      <Text heading style={styles.title}>
        How we use your location
      </Text>
      <Text style={styles.main}>
        SwaadExpress Delivery collects location data to send you nearby orders, show customers live order tracking, and
        mark your arrival at pickup and drop, even when the app is closed or not in use.
      </Text>
      <Text style={styles.body}>
        This happens only while you are online, and a &quot;You&apos;re online&quot; notification is shown the whole
        time. It stops when you go offline. The customer of your order and the SwaadExpress team can see your location.
      </Text>
      <Pressable onPress={onPrivacy} hitSlop={8} accessibilityRole="link">
        <Text style={[styles.link, { color: colors.primary }]}>Privacy Policy</Text>
      </Pressable>
      <View style={styles.row}>
        <Button variant="outline" onPress={onDecline} title="Not now" />
        <Button onPress={onAgree} title="Agree" />
      </View>
    </Dialog>
  );
}

const styles = StyleSheet.create({
  icon: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", marginBottom: 12 },
  title: { fontSize: 18, color: tw.gray900, marginBottom: 8 },
  main: { fontSize: 15, color: tw.gray900, lineHeight: 22, marginBottom: 10 },
  body: { fontSize: 14, color: tw.gray600, lineHeight: 20, marginBottom: 10 },
  link: { fontSize: 14, textDecorationLine: "underline", alignSelf: "flex-start" },
  row: { flexDirection: "row", justifyContent: "flex-end", gap: 8, marginTop: 14 },
});
