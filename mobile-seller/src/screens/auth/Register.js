// Seller/pages/Register.jsx: the phone number first, then the shop. The shop starts waiting for approval.
import { useState } from "react";
import { View } from "react-native";
import { sellerApi } from "../../api/seller";
import AuthFrame, { GoldLink, PrimaryGoldButton } from "../../components/auth/AuthFrame";
import { CodeField, PhoneStep } from "../../components/auth/OtpStep";
import { NEW_SHOP, ShopFields } from "../../components/ShopForm";
import { useAction, useForm } from "../../lib/hooks";
import { useSession } from "../../session";
import { Card, Field, Form, Text, TextInput, toast } from "../../ui";

export default function Register() {
  const { signIn } = useSession();
  const [phone, setPhone] = useState("");
  const form = useForm(() => ({ ...NEW_SHOP, otp: "", password: "" }));
  const { busy, run } = useAction();
  const send = async () => {
    if (!Number.isFinite(form.values.location?.lat)) {
      toast.error("Mark the shop on the map");
      return;
    }
    const data = await run(() => sellerApi.post("/auth/register", { ...form.values, phone }), { done: "Shop registered. SwaadExpress will check it soon" });
    if (data) await signIn(data);
  };
  const footer = <Text size={13} weight={500} color="#475569">Already registered? <GoldLink to="/login">Log in</GoldLink></Text>;
  if (!phone) {
    return (
      <AuthFrame title="Register your" accent="shop" subtitle="Sell groceries to SwaadExpress customers near you" footer={footer}>
        <PhoneStep purpose="signup" onSent={setPhone} label="Continue" />
      </AuthFrame>
    );
  }
  return (
    <AuthFrame wide title="Your" accent="shop" subtitle="Fill in the details. Documents and bank details can also be added later." footer={footer}>
      <Form onSubmit={send}>
        <Card>
          <View style={{ gap: 16 }}>
            <CodeField phone={phone} purpose="signup" {...form.bind("otp")} onChangePhone={() => setPhone("")} />
            <Field label="Password" required hint="At least 6 characters"><TextInput type="password" required minLength={6} maxLength={72} {...form.bind("password")} /></Field>
          </View>
        </Card>
        <ShopFields form={form} />
        <PrimaryGoldButton submit busy={busy} busyLabel="Registering..." style={{ marginTop: 8 }}>Register shop</PrimaryGoldButton>
      </Form>
    </AuthFrame>
  );
}
