// modules/auth/pages/PublicSupport.jsx (route /food/restaurant/support, opened by the Login
// "Support" link): merchant email and helpline cards from the public business settings, the
// merchant FAQs, business hours and the secure-support note. The web page uses Inter; the app
// renders it in the system font, the closest match it bundles.
import { router } from "expo-router";
import { ArrowLeft, Clock, Mail, MessageSquare, Phone, ShieldCheck } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Linking, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getBusinessSettings } from "../../api/content";
import { FontScope, Screen, Text } from "../../components/ui";
import { tw } from "../../theme/tokens";

const RED = "#DC2626";
const DEFAULTS = {
  supportEmail: "care.swaadexpress@gmail.com",
  supportPhone: "7869549428",
  supportHours: "Merchant support is available from 8 AM to 12 AM, 7 days a week.",
};

const FAQS = [
  {
    question: "How to update menu prices?",
    answer: "You can update prices instantly through the 'Menu Management' section in your portal.",
  },
  {
    question: "Delay in payout settlement?",
    answer: "Payouts are settled within 48 hours of order completion. Contact support for delays exceeding 3 days.",
  },
  {
    question: "Technical issue with tablet?",
    answer: "Restart the app and check internet connectivity. If issue persists, call our technical helpline.",
  },
];

function ContactCard({ Icon, title, value, action, onPress }) {
  return (
    <View style={styles.contactCard}>
      <View style={styles.contactIcon}>
        <Icon size={20} color={RED} />
      </View>
      <Text style={styles.contactTitle}>{title}</Text>
      <Text style={styles.contactValue} onPress={onPress}>
        {value}
      </Text>
      <Text style={styles.contactAction} onPress={onPress}>
        {action}
      </Text>
    </View>
  );
}

function InfoCard({ Icon, title, body }) {
  return (
    <View style={styles.infoCard}>
      <Icon size={18} color={RED} style={styles.iconTop} />
      <View style={styles.flex}>
        <Text style={styles.infoTitle}>{title}</Text>
        <Text style={styles.infoBody}>{body}</Text>
      </View>
    </View>
  );
}

export default function PublicSupportScreen() {
  const insets = useSafeAreaInsets();
  const [settings, setSettings] = useState(DEFAULTS);

  useEffect(() => {
    let cancelled = false;
    getBusinessSettings()
      .then((res) => {
        const data = res?.data;
        if (cancelled || !data || typeof data !== "object") return;
        setSettings({
          supportEmail: data.supportEmail || DEFAULTS.supportEmail,
          supportPhone: data.supportPhone || DEFAULTS.supportPhone,
          supportHours: data.supportHours || DEFAULTS.supportHours,
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace("/login"));
  const email = () => Linking.openURL(`mailto:${settings.supportEmail}`).catch(() => {});
  const call = () => Linking.openURL(`tel:${String(settings.supportPhone || "").replace(/[^0-9+]/g, "")}`).catch(() => {});

  return (
    <FontScope family="system">
      <Screen background="#F8F9FA">
        <View style={styles.header}>
          <Pressable onPress={goBack} style={styles.backBtn} hitSlop={8} accessibilityLabel="Back">
            <ArrowLeft size={20} color={tw.gray800} />
          </Pressable>
          <View>
            <Text style={styles.title}>Help & Support</Text>
            <Text style={styles.subtitle}>RESTAURANT PARTNER INFORMATION</Text>
          </View>
        </View>

        <ScrollView contentContainerStyle={[styles.body, { paddingBottom: 24 + insets.bottom }]}>
          <View style={styles.contacts}>
            <ContactCard
              Icon={Mail}
              title="MERCHANT SUPPORT"
              value={settings.supportEmail}
              action="EMAIL SUPPORT"
              onPress={email}
            />
            <ContactCard
              Icon={Phone}
              title="MERCHANT HELPLINE"
              value={settings.supportPhone}
              action="INSTANT CALL"
              onPress={call}
            />
          </View>

          <View style={styles.faqBlock}>
            <Text style={styles.faqHeading}>Merchant FAQs</Text>
            <View style={styles.faqList}>
              {FAQS.map((faq) => (
                <View key={faq.question} style={styles.faqRow}>
                  <MessageSquare size={18} color={RED} style={styles.iconTop} />
                  <View style={styles.flex}>
                    <Text style={styles.faqQ}>{faq.question}</Text>
                    <Text style={styles.faqA}>{faq.answer}</Text>
                  </View>
                </View>
              ))}
            </View>
          </View>

          <View style={styles.infoList}>
            <InfoCard Icon={Clock} title="BUSINESS HOURS" body={settings.supportHours} />
            <InfoCard
              Icon={ShieldCheck}
              title="SECURE SUPPORT"
              body="Our support staff will never ask for your password or financial credentials."
            />
          </View>

          <View style={styles.footer}>
            <Text style={styles.footerText}>LAST UPDATED: JUNE 2, 2026</Text>
            <Text style={styles.footerText}>© 2026 SWAADEXPRESS. ALL RIGHTS RESERVED.</Text>
          </View>
        </ScrollView>
      </Screen>
    </FontScope>
  );
}

const cardShadow = { boxShadow: "0px 2px 10px -4px rgba(0,0,0,0.05)" };

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: {
    backgroundColor: "#ffffff",
    paddingHorizontal: 16,
    paddingVertical: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: tw.gray100,
  },
  backBtn: { padding: 4, borderRadius: 9999 },
  title: { fontSize: 17, lineHeight: 21, fontWeight: "700", color: tw.gray900 },
  subtitle: { fontSize: 10, fontWeight: "700", color: tw.gray400, letterSpacing: 0.5, marginTop: 2 },
  body: { width: "100%", maxWidth: 448, alignSelf: "center", paddingHorizontal: 16, paddingTop: 24 },
  contacts: { gap: 16, marginBottom: 32 },
  contactCard: {
    backgroundColor: "#ffffff",
    borderRadius: 16,
    padding: 24,
    alignItems: "center",
    borderWidth: 1,
    borderColor: tw.gray50,
    ...cardShadow,
  },
  contactIcon: {
    width: 48,
    height: 48,
    borderWidth: 2,
    borderColor: RED,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
    backgroundColor: "rgba(254,242,242,0.5)",
  },
  contactTitle: { fontSize: 11, fontWeight: "700", color: tw.gray900, letterSpacing: 1.1, marginBottom: 8 },
  contactValue: { fontSize: 13, fontWeight: "500", color: tw.gray600, marginBottom: 12, textAlign: "center" },
  contactAction: { fontSize: 10, fontWeight: "700", color: RED, letterSpacing: 1 },
  faqBlock: { marginBottom: 32 },
  faqHeading: { fontSize: 17, fontWeight: "700", color: tw.gray900, marginBottom: 24 },
  faqList: { gap: 24 },
  faqRow: { flexDirection: "row", gap: 12 },
  iconTop: { marginTop: 2, flexShrink: 0 },
  faqQ: { fontSize: 13, fontWeight: "700", color: tw.gray900, marginBottom: 4 },
  faqA: { fontSize: 12, lineHeight: 19.5, color: tw.gray500 },
  infoList: { gap: 12, marginBottom: 48 },
  infoCard: {
    backgroundColor: "#ffffff",
    borderRadius: 14,
    padding: 16,
    flexDirection: "row",
    gap: 16,
    borderWidth: 1,
    borderColor: tw.gray50,
    ...cardShadow,
  },
  infoTitle: { fontSize: 10, fontWeight: "700", color: tw.gray900, letterSpacing: 1, marginBottom: 4 },
  infoBody: { fontSize: 11, lineHeight: 17.9, color: tw.gray500 },
  footer: { alignItems: "center", paddingBottom: 32, gap: 4 },
  footerText: { fontSize: 9, fontWeight: "700", color: tw.gray400, letterSpacing: 0.9 },
});
