import { useEffect, useRef, useState } from "react"
import { useAction } from "../../Grocery/shared/hooks"
import { Button, Field, TextInput } from "../../Grocery/shared/ui"
import { sellerApi } from "../api"
import { PhoneInputField, PrimaryGoldButton } from "./AuthFrame"

const validatePhone = (value) => {
  if (!value) return "Enter your 10-digit mobile number."
  if (!/^[6-9][0-9]{9}$/.test(value)) return "Enter a valid 10-digit mobile number starting with 6–9."
  return ""
}

/** Asks for a phone number and sends it a code. `onSent(phone)` moves on. */
export function PhoneStep({ purpose, onSent, label = "Send code" }) {
  const [phone, setPhone] = useState("")
  const [phoneError, setPhoneError] = useState("")
  const phoneRef = useRef(null)
  const { busy, run } = useAction()

  const send = async (event) => {
    event.preventDefault()
    const nextErr = validatePhone(phone)
    setPhoneError(nextErr)
    if (nextErr) {
      phoneRef.current?.focus()
      return
    }
    if (await run(() => sellerApi.post("/auth/otp", { phone, purpose }), { done: "Code sent" })) onSent(phone)
  }

  return (
    <form onSubmit={send} method="POST" noValidate className="space-y-4">
      <PhoneInputField
        id={`seller-otp-phone-${purpose}`}
        inputRef={phoneRef}
        value={phone}
        onChange={(val) => {
          setPhone(val)
          if (phoneError && /^[6-9][0-9]{9}$/.test(val)) setPhoneError("")
        }}
        onBlur={() => {
          if (phone) setPhoneError(validatePhone(phone))
        }}
        error={phoneError}
      />
      <PrimaryGoldButton busy={busy} busyLabel="Sending code..." className="mt-5">
        {label}
      </PrimaryGoldButton>
    </form>
  )
}

/** The code field with a button to send it again after 30 seconds. */
export function CodeField({ phone, purpose, value, onChange, onChangePhone }) {
  const [wait, setWait] = useState(30)
  const { busy, run } = useAction()
  useEffect(() => {
    if (!wait) return undefined
    const timer = setTimeout(() => setWait(wait - 1), 1000)
    return () => clearTimeout(timer)
  }, [wait])
  const again = async () => { if (await run(() => sellerApi.post("/auth/otp", { phone, purpose }), { done: "Code sent again" })) setWait(30) }
  return (
    <div>
      <Field label={`Code sent to +91 ${phone}`} required><TextInput required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{4,8}" maxLength={8} value={value} onChange={onChange} /></Field>
      <div className="mt-1.5 flex justify-between text-xs">
        <button type="button" onClick={onChangePhone} className="font-bold text-[#8C6914] hover:underline cursor-pointer">Change number</button>
        <Button type="button" variant="link" size="sm" className="h-auto p-0 text-xs font-bold text-[#8C6914]" disabled={wait > 0 || Boolean(busy)} onClick={again}>{wait ? `Send again in ${wait}s` : "Send again"}</Button>
      </div>
    </div>
  )
}
