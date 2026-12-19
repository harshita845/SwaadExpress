import { useState } from "react"
import { useNavigate } from "react-router-dom"
import { useAction } from "../../Grocery/shared/hooks"
import { Field, TextInput } from "../../Grocery/shared/ui"
import { BASE, sellerApi } from "../api"
import AuthFrame, { GoldLink, PrimaryGoldButton } from "./AuthFrame"
import { CodeField, PhoneStep } from "./OtpStep"

export default function ResetPassword() {
  const navigate = useNavigate()
  const [phone, setPhone] = useState("")
  const [otp, setOtp] = useState("")
  const [password, setPassword] = useState("")
  const { busy, run } = useAction()
  const save = async (event) => {
    event.preventDefault()
    if (await run(() => sellerApi.post("/auth/reset-password", { phone, otp, password }), { done: "Password changed. Log in with the new one" })) navigate(`${BASE}/login`, { replace: true })
  }
  return (
    <AuthFrame
      title="Reset"
      accent="password"
      subtitle="We send a code to the shop's mobile number"
      footer={<GoldLink to={`${BASE}/login`}>Back to log in</GoldLink>}
    >
      {!phone ? (
        <PhoneStep purpose="reset" onSent={setPhone} />
      ) : (
        <form onSubmit={save} className="space-y-4">
          <CodeField phone={phone} purpose="reset" value={otp} onChange={setOtp} onChangePhone={() => { setPhone(""); setOtp("") }} />
          <Field label="New password" required hint="At least 6 characters. You are logged out on every device."><TextInput type="password" required minLength={6} maxLength={72} autoComplete="new-password" value={password} onChange={setPassword} /></Field>
          <PrimaryGoldButton busy={busy} busyLabel="Saving password..." className="mt-4">
            Change password
          </PrimaryGoldButton>
        </form>
      )}
    </AuthFrame>
  )
}
