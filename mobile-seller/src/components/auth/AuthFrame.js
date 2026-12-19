// Seller/pages/AuthFrame.jsx: the shell of log in, registration and password reset, at phone width.
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { ArrowRight, CheckCircle2, Eye, EyeOff, Headphones, Heart, Lock, MessageCircle, Phone, ShieldCheck, Store, X } from "lucide-react-native";
import { useEffect, useState } from "react";
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, TextInput as RNTextInput, View, KeyboardAvoidingView, Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Defs, LinearGradient as SvgGradient, Path, Stop } from "react-native-svg";
import { FALLBACK_PHONE, loadSupportPhone, telHref } from "../../api/seller";
import { SITE_ORIGIN } from "../../config";
import { Modal, Text, useFormContext } from "../../ui";
import { fonts } from "../../ui/theme";

const GOLD = "#8C6914";

function BotanicalLeaf({ size = 32, rotate = 0, opacity = 0.9 }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" style={{ transform: [{ rotate: `${rotate}deg` }], opacity }}>
      <Defs>
        <SvgGradient id="leaf" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#4ADE80" />
          <Stop offset="0.45" stopColor="#22C55E" />
          <Stop offset="1" stopColor="#15803D" />
        </SvgGradient>
      </Defs>
      <Path d="M12 52 C 16 32, 34 16, 56 10 C 52 30, 36 48, 12 52 Z" fill="url(#leaf)" />
      <Path d="M14 50 Q 32 30 52 14" stroke="#166534" strokeWidth={1.5} strokeLinecap="round" opacity={0.6} fill="none" />
      <Path d="M26 38 Q 32 34 36 36" stroke="#166534" strokeWidth={1} strokeLinecap="round" opacity={0.4} fill="none" />
      <Path d="M36 28 Q 42 24 46 26" stroke="#166534" strokeWidth={1} strokeLinecap="round" opacity={0.4} fill="none" />
    </Svg>
  );
}

const openSite = (path) => Linking.openURL(`${SITE_ORIGIN}${path}`).catch(() => {});

export default function AuthFrame({ title, accent, subtitle, wide = false, children, footer }) {
  const insets = useSafeAreaInsets();
  const [support, setSupport] = useState(false);
  const [phone, setPhone] = useState(FALLBACK_PHONE);
  useEffect(() => {
    loadSupportPhone().then(setPhone).catch(() => {});
  }, []);
  const digits = String(phone || "").replace(/\D/g, "").slice(-10);
  const whatsapp = digits ? `https://wa.me/91${digits}` : "https://wa.me/917357190567";
  const heroHeight = wide ? 200 : 240;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <LinearGradient colors={["#FFFDF9", "#FFF9F4", "#FFF3EC"]} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, paddingBottom: 24 + insets.bottom }} keyboardShouldPersistTaps="handled">
          {/* Hero photo and curved edge */}
          <View style={{ height: heroHeight + insets.top, overflow: "hidden" }}>
            <Image source={require("../../../assets/images/hero_bg.jpg")} style={StyleSheet.absoluteFill} contentFit="cover" accessibilityLabel="SwaadExpress Seller Marketplace" />
            <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(60,40,10,0.18)" }]} />
            <LinearGradient colors={["rgba(11,11,11,0.9)", "rgba(67,51,13,0.55)", "transparent"]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
            <LinearGradient colors={["rgba(0,0,0,0.25)", "transparent", "rgba(0,0,0,0.45)"]} style={StyleSheet.absoluteFill} />
            <View style={[styles.coin, { top: 12 + insets.top }]} pointerEvents="none">
              <View style={styles.coinInner} />
            </View>
            <View style={{ position: "absolute", top: 12 + insets.top, left: 80 }} pointerEvents="none"><BotanicalLeaf size={36} rotate={-25} opacity={0.95} /></View>
            <View style={{ position: "absolute", top: 64 + insets.top, right: 36 }} pointerEvents="none"><Store size={40} color="#E6C35C" strokeWidth={2.1} /></View>
            <Pressable accessibilityRole="button" onPress={() => setSupport(true)} style={[styles.supportBtn, { top: 20 + insets.top }]}>
              <Headphones size={16} color="#FFFFFF" strokeWidth={2.4} />
              <Text size={14} weight={700} color="#FFFFFF">Support</Text>
            </Pressable>
            <Svg viewBox="0 0 500 120" preserveAspectRatio="none" width="100%" height={64} style={{ position: "absolute", bottom: -1, left: 0, right: 0 }}>
              <Path d="M0,0 C150,110 350,110 500,0 L500,120 L0,120 Z" fill="#FFFDF9" />
            </Svg>
          </View>

          {/* Logo badge and role */}
          <View style={{ alignItems: "center", marginTop: -64, zIndex: 2 }}>
            <View style={styles.badge}>
              <View style={styles.badgeInner}>
                <Image source={require("../../../assets/images/logo.png")} style={{ width: "100%", height: "100%" }} contentFit="contain" accessibilityLabel="SwaadExpress Seller" />
              </View>
            </View>
            <Text size={12} weight={900} color="#4B5563" style={{ marginTop: 12, letterSpacing: 3 }}>SELLER PARTNER</Text>
            <View style={{ width: 48, height: 4, borderRadius: 2, backgroundColor: GOLD, marginTop: 6 }} />
          </View>

          {!wide ? (
            <>
              <View style={{ position: "absolute", top: 310 + insets.top, left: -8 }} pointerEvents="none"><BotanicalLeaf size={44} rotate={-35} /></View>
              <View style={{ position: "absolute", top: 330 + insets.top, right: -8 }} pointerEvents="none"><BotanicalLeaf size={40} rotate={30} opacity={0.85} /></View>
            </>
          ) : null}

          {/* The card */}
          <View style={{ paddingHorizontal: wide ? 16 : 20, marginTop: 16, zIndex: 2 }}>
            <View style={[styles.card, wide ? { borderRadius: 24, padding: 20 } : { borderRadius: 40, padding: 24 }]}>
              <View style={{ alignItems: "center", marginBottom: 24 }}>
                <Text align="center" style={{ fontFamily: fonts.outfit, fontSize: 28, lineHeight: 34, color: "#111827" }}>
                  {title}
                  {accent ? <Text style={{ fontFamily: fonts.outfit, fontSize: 28, lineHeight: 34 }} color={GOLD}>{` ${accent}`}</Text> : null}
                </Text>
                {subtitle ? <Text size={14} weight={500} color="#64748B" align="center" style={{ marginTop: 8, maxWidth: wide ? 512 : 270 }}>{subtitle}</Text> : null}
              </View>
              {children}
            </View>
          </View>

          {/* Footer and terms */}
          <View style={{ alignItems: "center", paddingHorizontal: 16, marginTop: 20, gap: 12 }}>
            {footer ? <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center" }}>{footer}</View> : null}
            <Text size={12} weight={500} color="#6B7280" align="center">
              {"By continuing, you agree to SwaadExpress's\n"}
              <Text size={12} weight={700} color={GOLD} style={{ textDecorationLine: "underline" }} onPress={() => openSite("/food/restaurant/profile/terms")}>Terms of Service</Text>
              {" & "}
              <Text size={12} weight={700} color={GOLD} style={{ textDecorationLine: "underline" }} onPress={() => openSite("/food/restaurant/profile/privacy")}>Privacy Policy</Text>
            </Text>
          </View>

          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 20, marginTop: 20 }}>
            <Trust icon={ShieldCheck} label="BUSINESS VERIFIED" />
            <View style={{ width: 1, height: 16, backgroundColor: "#D1D5DB" }} />
            <Trust icon={Heart} label="PARTNER SUCCESS" />
          </View>
        </ScrollView>
      </LinearGradient>

      <Modal open={support} onClose={() => setSupport(false)} title="Seller Partner Support" footer={(
        <Pressable onPress={() => setSupport(false)} style={styles.close}><Text size={12} weight={600} color="#FFFFFF">Close</Text></Pressable>
      )}>
        <View style={{ gap: 10 }}>
          <Contact icon={Phone} tint="#059669" title="Seller Helpline" text={phone} onPress={() => Linking.openURL(telHref(phone)).catch(() => {})} />
          <Contact icon={MessageCircle} tint="#25D366" title="WhatsApp Help" text="Instant Chat" onPress={() => Linking.openURL(whatsapp).catch(() => {})} />
          <Text size={10} weight={700} color="#9CA3AF" style={{ letterSpacing: 1, marginTop: 6 }}>COMMON QUESTIONS</Text>
          <Faq q="Registering a new shop?" a="Enter your 10-digit mobile number to verify via OTP, then add your shop details and location. Documents can also be uploaded later." />
          <Faq q="Staff member cannot log in?" a="Ask your shop owner to verify your registered mobile number and permissions under Seller > Staff." />
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const Trust = ({ icon: Icon, label }) => (
  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
    <View style={styles.trustIcon}><Icon size={14} color={GOLD} /></View>
    <Text size={10} weight={900} color="#9CA3AF" style={{ letterSpacing: 1 }}>{label}</Text>
  </View>
);

const Contact = ({ icon: Icon, tint, title, text, onPress }) => (
  <Pressable onPress={onPress} style={({ pressed }) => [styles.contact, pressed && { backgroundColor: "#F3F4F6" }]}>
    <View style={[styles.contactIcon, { backgroundColor: `${tint}1A` }]}><Icon size={16} color={tint} /></View>
    <View>
      <Text size={12} weight={700} color="#111827">{title}</Text>
      <Text size={11} color="#6B7280">{text}</Text>
    </View>
  </Pressable>
);

const Faq = ({ q, a }) => (
  <View style={styles.faq}>
    <Text size={12} weight={600} color="#111827">{q}</Text>
    <Text size={11} color="#6B7280">{a}</Text>
  </View>
);

const Label = ({ children }) => (
  <Text size={11} weight={900} color={GOLD} style={{ letterSpacing: 2, paddingHorizontal: 4 }}>
    {children} <Text size={11} color="#EF4444">*</Text>
  </Text>
);

const ErrorText = ({ children }) => (children ? <Text size={12} weight={500} color="#DC2626" accessibilityRole="alert" style={{ paddingHorizontal: 4 }}>{children}</Text> : null);

export function PhoneInputField({ label = "Mobile Number", value, onChange, onBlur, error, inputRef, autoFocus = true, returnKeyType = "done", onSubmitEditing }) {
  const valid = /^[6-9][0-9]{9}$/.test(value);
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <Label>{label.toUpperCase()}</Label>
      <View style={[styles.box, focused && styles.boxFocus, error && styles.boxError]}>
        <Image source={{ uri: "https://flagcdn.com/w40/in.png" }} style={{ width: 20, height: 14, borderRadius: 2 }} />
        <Text size={16} weight={700} color="#1F2937" style={{ marginLeft: 8 }}>+91</Text>
        <View style={styles.divider} />
        <RNTextInput
          ref={inputRef}
          value={value}
          onChangeText={(text) => onChange(text.replace(/\D/g, "").slice(0, 10))}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            onBlur?.();
          }}
          keyboardType="number-pad"
          autoComplete="tel-national"
          textContentType="telephoneNumber"
          maxLength={10}
          autoFocus={autoFocus}
          returnKeyType={returnKeyType}
          onSubmitEditing={onSubmitEditing}
          placeholder="00000 00000"
          placeholderTextColor="#D1D5DB"
          accessibilityLabel={label}
          style={[styles.boxInput, { fontFamily: fonts[700], letterSpacing: 1.5 }]}
        />
        {value.length > 0 ? (
          valid ? <CheckCircle2 size={20} color="#10B981" strokeWidth={2.5} /> : (
            <Pressable accessibilityLabel="Clear mobile number" hitSlop={8} onPress={() => { onChange(""); inputRef?.current?.focus(); }}>
              <X size={16} color="#9CA3AF" />
            </Pressable>
          )
        ) : null}
      </View>
      <ErrorText>{error}</ErrorText>
    </View>
  );
}

export function PasswordInputField({ label = "Password", value, onChange, onBlur, error, inputRef, placeholder = "Enter your password", autoComplete = "current-password", onSubmitEditing }) {
  const [show, setShow] = useState(false);
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <Label>{label.toUpperCase()}</Label>
      <View style={[styles.box, focused && styles.boxFocus, error && styles.boxError]}>
        <Lock size={16} color={GOLD} />
        <View style={styles.divider} />
        <RNTextInput
          ref={inputRef}
          value={value}
          onChangeText={onChange}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            onBlur?.();
          }}
          secureTextEntry={!show}
          autoComplete={autoComplete === "new-password" ? "new-password" : "current-password"}
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={72}
          returnKeyType="done"
          onSubmitEditing={onSubmitEditing}
          placeholder={placeholder}
          placeholderTextColor="#D1D5DB"
          accessibilityLabel={label}
          style={[styles.boxInput, { fontFamily: fonts[600] }]}
        />
        <Pressable accessibilityLabel={show ? "Hide password" : "Show password"} hitSlop={8} onPress={() => setShow(!show)}>
          {show ? <EyeOff size={16} color="#9CA3AF" /> : <Eye size={16} color="#9CA3AF" />}
        </Pressable>
      </View>
      <ErrorText>{error}</ErrorText>
    </View>
  );
}

/** `submit` sends the surrounding <Form> with its checks; otherwise `onPress` runs. */
export function PrimaryGoldButton({ busy, busyLabel = "Please wait...", children, onPress, submit, style }) {
  const form = useFormContext();
  return (
    <Pressable accessibilityRole="button" disabled={Boolean(busy)} onPress={() => (submit && form ? form.submit() : onPress?.())} style={({ pressed }) => [{ borderRadius: 999, opacity: busy ? 0.6 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] }, styles.goldShadow, style]}>
      <LinearGradient colors={["#A67C1A", "#8C6914", "#5E4710"]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={styles.gold}>
        {busy ? <ActivityIndicator color="#FFFFFF" /> : null}
        <Text size={17} weight={700} color="#FFFFFF" style={{ letterSpacing: 0.4 }}>{busy ? busyLabel : children}</Text>
        {busy ? null : <ArrowRight size={20} color="#FFFFFF" strokeWidth={2.8} />}
      </LinearGradient>
    </Pressable>
  );
}

export const GoldLink = ({ to, children, replace = true }) => (
  <Text size={13} weight={700} color={GOLD} style={{ textDecorationLine: "underline" }} onPress={() => (replace ? router.replace(to) : router.push(to))}>{children}</Text>
);

const styles = StyleSheet.create({
  coin: { position: "absolute", left: 12, width: 64, height: 64, borderRadius: 32, backgroundColor: "#B8902A", borderWidth: 2, borderColor: "rgba(230,195,92,0.4)", alignItems: "center", justifyContent: "center", opacity: 0.9 },
  coinInner: { width: 48, height: 48, borderRadius: 24, borderWidth: 1, borderColor: "rgba(254,240,138,0.4)" },
  supportBtn: { position: "absolute", right: 20, zIndex: 3, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: "rgba(0,0,0,0.3)" },
  badge: { width: 112, height: 112, borderRadius: 56, backgroundColor: "#FFFFFF", borderWidth: 4, borderColor: "#FFFFFF", padding: 6, shadowColor: "#000", shadowOpacity: 0.12, shadowRadius: 16, shadowOffset: { width: 0, height: 12 }, elevation: 8 },
  badgeInner: { flex: 1, borderRadius: 999, backgroundColor: "#0B0B0B", overflow: "hidden" },
  card: { backgroundColor: "rgba(255,255,255,0.97)", borderWidth: 1, borderColor: "#FFFFFF", shadowColor: "#000", shadowOpacity: 0.06, shadowRadius: 22, shadowOffset: { width: 0, height: 15 }, elevation: 3 },
  trustIcon: { width: 20, height: 20, borderRadius: 10, borderWidth: 1, borderColor: "rgba(140,105,20,0.3)", alignItems: "center", justifyContent: "center" },
  contact: { flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: 16, backgroundColor: "#F9FAFB", borderWidth: 1, borderColor: "#F3F4F6" },
  contactIcon: { width: 32, height: 32, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  faq: { padding: 10, borderRadius: 12, backgroundColor: "#F9FAFB", borderWidth: 1, borderColor: "#F3F4F6", gap: 4 },
  close: { flex: 1, height: 36, borderRadius: 12, backgroundColor: GOLD, alignItems: "center", justifyContent: "center" },
  box: { minHeight: 52, backgroundColor: "#FFFFFF", borderRadius: 16, borderWidth: 1, borderColor: "rgba(229,231,235,0.9)", paddingHorizontal: 16, flexDirection: "row", alignItems: "center" },
  boxFocus: { borderColor: "rgba(140,105,20,0.7)" },
  boxError: { borderColor: "#F87171" },
  boxInput: { flex: 1, fontSize: 16, color: "#111827", paddingVertical: 12, minWidth: 0 },
  divider: { width: 1, height: 24, backgroundColor: "#E5E7EB", marginHorizontal: 12 },
  gold: { minHeight: 54, borderRadius: 999, paddingHorizontal: 24, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  goldShadow: { shadowColor: "#8C6914", shadowOpacity: 0.36, shadowRadius: 14, shadowOffset: { width: 0, height: 12 }, elevation: 6 },
});
