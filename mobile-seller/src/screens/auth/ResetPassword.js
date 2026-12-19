// Seller/pages/ResetPassword.jsx
import { router } from "expo-router";
import { useState } from "react";
import { sellerApi } from "../../api/seller";
import AuthFrame, { GoldLink, PrimaryGoldButton } from "../../components/auth/AuthFrame";
import { CodeField, PhoneStep } from "../../components/auth/OtpStep";
import { useAction } from "../../lib/hooks";
import { useSession } from "../../session";
import { Field, Form, TextInput } from "../../ui";

export default function ResetPassword() {
  const { status } = useSession();
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [password, setPassword] = useState("");
  const { busy, run } = useAction();
  const back = status === "in" ? "/" : "/login";
  const save = async () => {
    if (await run(() => sellerApi.post("/auth/reset-password", { phone, otp, password }), { done: "Password changed. Log in with the new one" })) router.replace("/login");
  };
  return (
    <AuthFrame title="Reset" accent="password" subtitle="We send a code to the shop's mobile number" footer={<GoldLink to={back}>Back to log in</GoldLink>}>
      {!phone ? (
        <PhoneStep purpose="reset" onSent={setPhone} />
      ) : (
        <Form onSubmit={save}>
          <CodeField phone={phone} purpose="reset" value={otp} onChange={setOtp} onChangePhone={() => { setPhone(""); setOtp(""); }} />
          <Field label="New password" required hint="At least 6 characters. You are logged out on every device."><TextInput type="password" required minLength={6} maxLength={72} value={password} onChange={setPassword} /></Field>
          <PrimaryGoldButton submit busy={busy} busyLabel="Saving password..." style={{ marginTop: 8 }}>Change password</PrimaryGoldButton>
        </Form>
      )}
    </AuthFrame>
  );
}
