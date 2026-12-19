// Seller/pages/Login.jsx
import { router } from "expo-router";
import { useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { sellerApi } from "../../api/seller";
import AuthFrame, { GoldLink, PasswordInputField, PhoneInputField, PrimaryGoldButton } from "../../components/auth/AuthFrame";
import { validatePhone } from "../../components/auth/OtpStep";
import { useAction } from "../../lib/hooks";
import { useSession } from "../../session";
import { Text } from "../../ui";

export default function Login() {
  const { signIn } = useSession();
  const { busy, run } = useAction();
  const phoneRef = useRef(null);
  const passwordRef = useRef(null);
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [phoneError, setPhoneError] = useState("");
  const [passwordError, setPasswordError] = useState("");

  const send = async () => {
    const nextPhoneErr = validatePhone(phone);
    const nextPassErr = password ? "" : "Enter your password.";
    setPhoneError(nextPhoneErr);
    setPasswordError(nextPassErr);
    if (nextPhoneErr) {
      phoneRef.current?.focus();
      return;
    }
    if (nextPassErr) {
      passwordRef.current?.focus();
      return;
    }
    const data = await run(() => sellerApi.post("/auth/login", { phone, password }));
    if (data) await signIn(data);
  };

  return (
    <AuthFrame
      title="Log in to your"
      accent="shop"
      subtitle="Shop owners and their staff log in here"
      footer={<Text size={13} weight={500} color="#475569">New to SwaadExpress? <GoldLink to="/register">Register your shop</GoldLink></Text>}
    >
      <View style={{ gap: 16 }}>
        <PhoneInputField
          inputRef={phoneRef}
          value={phone}
          onChange={(val) => {
            setPhone(val);
            if (phoneError && /^[6-9][0-9]{9}$/.test(val)) setPhoneError("");
          }}
          onBlur={() => {
            if (phone) setPhoneError(validatePhone(phone));
          }}
          returnKeyType="next"
          onSubmitEditing={() => passwordRef.current?.focus()}
          error={phoneError}
        />
        <PasswordInputField
          inputRef={passwordRef}
          value={password}
          onChange={(val) => {
            setPassword(val);
            if (passwordError && val) setPasswordError("");
          }}
          onBlur={() => {
            if (password) setPasswordError("");
          }}
          onSubmitEditing={send}
          error={passwordError}
        />
        <PrimaryGoldButton busy={busy} busyLabel="Logging in..." onPress={send} style={{ marginTop: 4 }}>Log in</PrimaryGoldButton>
        <Pressable onPress={() => router.push("/reset-password")} style={{ alignSelf: "center", paddingVertical: 4 }} accessibilityRole="link">
          <Text size={14} weight={700} color="#8C6914">Forgot password?</Text>
        </Pressable>
      </View>
    </AuthFrame>
  );
}
