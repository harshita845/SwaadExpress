import { useState } from "react"
import { toast } from "sonner"
import { useAction, useForm } from "../../Grocery/shared/hooks"
import { NEW_SHOP, ShopFields } from "../../Grocery/shared/ShopForm"
import { Card, Field, TextInput } from "../../Grocery/shared/ui"
import { BASE, sellerApi } from "../api"
import { useSession } from "../session"
import AuthFrame, { GoldLink, PrimaryGoldButton } from "./AuthFrame"
import { CodeField, PhoneStep } from "./OtpStep"

/** Sign-up: the phone number first, then the shop. The shop starts waiting for approval. */
export default function Register() {
  const { signIn } = useSession()
  const [phone, setPhone] = useState("")
  const form = useForm(() => ({ ...NEW_SHOP, otp: "", password: "" }))
  const { busy, run } = useAction()
  const send = async (event) => {
    event.preventDefault()
    if (!Number.isFinite(form.values.location?.lat)) { toast.error("Mark the shop on the map"); return }
    const data = await run(() => sellerApi.post("/auth/register", { ...form.values, phone }), { done: "Shop registered. SwaadExpress will check it soon" })
    if (data) signIn(data)
  }
  const footer = <>Already registered? <GoldLink to={`${BASE}/login`}>Log in</GoldLink></>
  if (!phone) {
    return (
      <AuthFrame
        title="Register your"
        accent="shop"
        subtitle="Sell groceries to SwaadExpress customers near you"
        footer={footer}
      >
        <PhoneStep purpose="signup" onSent={setPhone} label="Continue" />
      </AuthFrame>
    )
  }
  return (
    <AuthFrame
      wide
      title="Your"
      accent="shop"
      subtitle="Fill in the details. Documents and bank details can also be added later."
      footer={footer}
    >
      <form onSubmit={send} className="space-y-4">
        <Card>
          <div className="grid sm:grid-cols-2 gap-4">
            <CodeField phone={phone} purpose="signup" {...form.bind("otp")} onChangePhone={() => setPhone("")} />
            <Field label="Password" required hint="At least 6 characters"><TextInput type="password" required minLength={6} maxLength={72} autoComplete="new-password" {...form.bind("password")} /></Field>
          </div>
        </Card>
        <ShopFields form={form} />
        <div className="flex justify-end pt-2">
          <PrimaryGoldButton busy={busy} busyLabel="Registering..." className="sm:w-auto sm:min-w-[220px]">
            Register shop
          </PrimaryGoldButton>
        </div>
      </form>
    </AuthFrame>
  )
}
