import { useRef, useState } from "react"
import { Link } from "react-router-dom"
import { useAction } from "../../Grocery/shared/hooks"
import { BASE, sellerApi } from "../api"
import { useSession } from "../session"
import AuthFrame, {
  GoldLink,
  PasswordInputField,
  PhoneInputField,
  PrimaryGoldButton,
} from "./AuthFrame"

const validatePhone = (value) => {
  if (!value) return "Enter your 10-digit mobile number."
  if (!/^[6-9][0-9]{9}$/.test(value)) return "Enter a valid 10-digit mobile number starting with 6–9."
  return ""
}

export default function Login() {
  const { signIn } = useSession()
  const { busy, run } = useAction()

  const phoneRef = useRef(null)
  const passwordRef = useRef(null)

  const [phone, setPhone] = useState("")
  const [password, setPassword] = useState("")
  const [phoneError, setPhoneError] = useState("")
  const [passwordError, setPasswordError] = useState("")

  const send = async (event) => {
    event.preventDefault()

    const nextPhoneErr = validatePhone(phone)
    const nextPassErr = password ? "" : "Enter your password."
    setPhoneError(nextPhoneErr)
    setPasswordError(nextPassErr)

    if (nextPhoneErr) {
      phoneRef.current?.focus()
      return
    }
    if (nextPassErr) {
      passwordRef.current?.focus()
      return
    }

    const data = await run(() => sellerApi.post("/auth/login", { phone, password }))
    if (data) signIn(data)
  }

  return (
    <AuthFrame
      title="Log in to your"
      accent="shop"
      subtitle="Shop owners and their staff log in here"
      footer={
        <>
          New to SwaadExpress? <GoldLink to={`${BASE}/register`}>Register your shop</GoldLink>
        </>
      }
    >
      <form onSubmit={send} method="POST" noValidate className="space-y-4">
        <PhoneInputField
          id="seller-phone"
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
          enterKeyHint="next"
        />

        <PasswordInputField
          id="seller-password"
          inputRef={passwordRef}
          value={password}
          onChange={(val) => {
            setPassword(val)
            if (passwordError && val) setPasswordError("")
          }}
          onBlur={() => {
            if (password) setPasswordError("")
          }}
          error={passwordError}
        />

        <PrimaryGoldButton busy={busy} busyLabel="Logging in..." className="mt-5">
          Log in
        </PrimaryGoldButton>

        <p className="text-center pt-1">
          <Link
            to={`${BASE}/reset-password`}
            className="inline-block py-1 text-sm font-bold text-[#8C6914] hover:text-[#5E4710] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8C6914] rounded"
          >
            Forgot password?
          </Link>
        </p>
      </form>
    </AuthFrame>
  )
}
