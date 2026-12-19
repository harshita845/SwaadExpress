// Seller/pages/OtpStep.jsx
import { useEffect, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { sellerApi } from "../../api/seller";
import { useAction } from "../../lib/hooks";
import { Field, Text, TextInput } from "../../ui";
import { PhoneInputField, PrimaryGoldButton } from "./AuthFrame";

export const validatePhone = (value) => {
  if (!value) return "Enter your 10-digit mobile number.";
  if (!/^[6-9][0-9]{9}$/.test(value)) return "Enter a valid 10-digit mobile number starting with 6–9.";
  return "";
};

/** Asks for a phone number and sends it a code. `onSent(phone)` moves on. */
export function PhoneStep({ purpose, onSent, label = "Send code" }) {
  const [phone, setPhone] = useState("");
  const [phoneError, setPhoneError] = useState("");
  const phoneRef = useRef(null);
  const { busy, run } = useAction();

  const send = async () => {
    const nextErr = validatePhone(phone);
    setPhoneError(nextErr);
    if (nextErr) {
      phoneRef.current?.focus();
      return;
    }
    if (await run(() => sellerApi.post("/auth/otp", { phone, purpose }), { done: "Code sent" })) onSent(phone);
  };

  return (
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
        onSubmitEditing={send}
        error={phoneError}
      />
      <PrimaryGoldButton busy={busy} busyLabel="Sending code..." onPress={send} style={{ marginTop: 4 }}>{label}</PrimaryGoldButton>
    </View>
  );
}

/** The code field with a button to send it again after 30 seconds. */
export function CodeField({ phone, purpose, value, onChange, onChangePhone }) {
  const [wait, setWait] = useState(30);
  const { busy, run } = useAction();
  useEffect(() => {
    if (!wait) return undefined;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);
  const again = async () => {
    if (await run(() => sellerApi.post("/auth/otp", { phone, purpose }), { done: "Code sent again" })) setWait(30);
  };
  const off = wait > 0 || Boolean(busy);
  return (
    <View>
      <Field label={`Code sent to +91 ${phone}`} required>
        <TextInput required inputMode="numeric" pattern="[0-9]{4,8}" maxLength={8} value={value} onChange={(text) => onChange(text.replace(/\D/g, ""))} />
      </Field>
      <View style={{ marginTop: 6, flexDirection: "row", justifyContent: "space-between" }}>
        <Pressable onPress={onChangePhone} hitSlop={8}><Text size={12} weight={700} color="#8C6914">Change number</Text></Pressable>
        <Pressable onPress={again} disabled={off} hitSlop={8}>
          <Text size={12} weight={700} color="#8C6914" style={{ opacity: off ? 0.5 : 1 }}>{wait ? `Send again in ${wait}s` : "Send again"}</Text>
        </Pressable>
      </View>
    </View>
  );
}
