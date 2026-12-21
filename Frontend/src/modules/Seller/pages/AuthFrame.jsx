import { useId, useState } from "react"
import { Link } from "react-router-dom"
import { motion } from "framer-motion"
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Headphones,
  Heart,
  Loader2,
  Lock,
  MessageCircle,
  Phone,
  ShieldCheck,
  Store,
  X,
} from "lucide-react"
import { Button } from "@food/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@food/components/ui/dialog"
import { telHref, useSupportContact } from "@food/hooks/useSupportContact"

function BotanicalLeaf({ className = "w-8 h-8", rotate = 0, opacity = 0.9 }) {
  const uid = useId().replace(/:/g, "")
  const gradId = `sellerLeafGrad-${uid}`
  const shadowId = `sellerLeafShadow-${uid}`

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 64 64"
      className={className}
      style={{ transform: `rotate(${rotate}deg)`, opacity }}
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#4ADE80" />
          <stop offset="45%" stopColor="#22C55E" />
          <stop offset="100%" stopColor="#15803D" />
        </linearGradient>
        <filter id={shadowId} x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="1" dy="3" stdDeviation="3" floodColor="#14532D" floodOpacity="0.25" />
        </filter>
      </defs>
      <path
        d="M12 52 C 16 32, 34 16, 56 10 C 52 30, 36 48, 12 52 Z"
        fill={`url(#${gradId})`}
        filter={`url(#${shadowId})`}
      />
      <path
        d="M14 50 Q 32 30 52 14"
        stroke="#166534"
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity="0.6"
        fill="none"
      />
      <path d="M26 38 Q 32 34 36 36" stroke="#166534" strokeWidth="1" strokeLinecap="round" opacity="0.4" fill="none" />
      <path d="M36 28 Q 42 24 46 26" stroke="#166534" strokeWidth="1" strokeLinecap="round" opacity="0.4" fill="none" />
    </svg>
  )
}

/** Shared partner-style shell for Seller login, registration, and password reset. */
export default function AuthFrame({ title, accent, subtitle, wide = false, children, footer }) {
  const supportContact = useSupportContact()
  const [showSupportModal, setShowSupportModal] = useState(false)

  const whatsappDigits = String(supportContact.supportPhone || "").replace(/\D/g, "").slice(-10)
  const whatsappUrl = whatsappDigits ? `https://wa.me/91${whatsappDigits}` : "https://wa.me/917357190567"

  return (
    <div className="min-h-dvh bg-[#FFF9F4] text-[#1e293b] flex justify-center items-center relative overflow-x-hidden font-['Poppins']">
      <div
        className={`w-full min-h-dvh bg-gradient-to-b from-[#FFFDF9] via-[#FFF9F4] to-[#FFF3EC] relative flex flex-col justify-between pb-6 overflow-hidden ${
          wide
            ? "max-w-6xl sm:shadow-[0_20px_60px_rgba(0,0,0,0.06)]"
            : "max-w-[430px] sm:shadow-[0_20px_60px_rgba(0,0,0,0.08)]"
        }`}
      >
        {/* Top Photographic Hero Banner & Curved Separator */}
        <div className={`relative w-full overflow-hidden ${wide ? "h-[200px] sm:h-[220px]" : "h-[240px] sm:h-[260px]"}`}>
          <img
            src="/images/hero_bg.png"
            alt="SwaadExpress Seller Marketplace"
            className="w-full h-full object-cover object-center filter brightness-[0.88] contrast-105 sepia-[.25] saturate-[.85]"
            onError={(e) => {
              e.currentTarget.onerror = null
              e.currentTarget.src = "/restaurant-banner.jpg"
            }}
          />

          <div className="absolute inset-0 bg-gradient-to-r from-[#0B0B0B]/90 via-[#43330D]/55 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-black/25" />

          <div
            aria-hidden="true"
            className="absolute top-3 left-3 w-16 h-16 rounded-full bg-radial from-[#D4AF37] to-[#5E4710] shadow-lg border-2 border-[#E6C35C]/40 flex items-center justify-center pointer-events-none opacity-90 overflow-hidden"
          >
            <div className="w-12 h-12 rounded-full border border-yellow-200/40 relative flex items-center justify-center">
              <div className="absolute w-2 h-2 rounded-full bg-yellow-100/60" />
              <div className="absolute top-1 left-3 w-1.5 h-1.5 rounded-full bg-yellow-200/80" />
              <div className="absolute bottom-2 right-2 w-1.5 h-1.5 rounded-full bg-yellow-200/80" />
              <div className="absolute top-2 right-2 w-1.5 h-1.5 rounded-full bg-yellow-200/80" />
            </div>
          </div>

          <div className="absolute top-3 left-20 pointer-events-none">
            <BotanicalLeaf className="w-9 h-9" rotate={-25} opacity={0.95} />
          </div>

          <div aria-hidden="true" className="absolute top-16 right-9 pointer-events-none drop-shadow-md">
            <Store className="w-10 h-10 text-[#E6C35C] stroke-[2.1]" />
          </div>

          <button
            type="button"
            onClick={() => setShowSupportModal(true)}
            className="absolute top-5 right-5 z-20 flex items-center gap-1.5 text-white/95 hover:text-white font-bold text-sm drop-shadow-md px-3.5 py-2 rounded-full bg-black/25 hover:bg-black/40 backdrop-blur-sm transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E6C35C]"
          >
            <Headphones className="w-4 h-4 stroke-[2.4]" />
            <span>Support</span>
          </button>

          <div aria-hidden="true" className="absolute -bottom-1 left-0 right-0 pointer-events-none">
            <svg viewBox="0 0 500 120" preserveAspectRatio="none" className="w-full h-16 sm:h-20">
              <path d="M0,0 C150,110 350,110 500,0 L500,120 L0,120 Z" fill="#FFFDF9" />
            </svg>
          </div>
        </div>

        {/* Center Overlapping Logo Badge & Role Label */}
        <div className="relative z-20 flex flex-col items-center -mt-16 sm:-mt-20">
          <motion.div
            initial={{ scale: 0.85, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.45, type: "spring", stiffness: 200, damping: 20 }}
            className="w-28 h-28 sm:w-32 sm:h-32 rounded-full bg-white shadow-[0_12px_32px_rgba(0,0,0,0.12)] border-4 border-white overflow-hidden p-1.5 flex items-center justify-center relative group"
          >
            <div className="w-full h-full rounded-full bg-[#0B0B0B] overflow-hidden flex items-center justify-center">
              <img
                src="/logo.png"
                alt="SwaadExpress Seller"
                className="w-full h-full object-contain filter drop-shadow select-none pointer-events-none group-hover:scale-105 transition-transform duration-300"
              />
            </div>
          </motion.div>

          <div className="text-center mt-3">
            <p className="text-[12px] sm:text-[13px] font-black uppercase tracking-[0.26em] text-[#4b5563]">
              SELLER PARTNER
            </p>
            <div className="w-12 h-1 bg-[#8C6914] rounded-full mx-auto mt-1.5" />
          </div>
        </div>

        {/* Floating Botanical Leaves behind Card */}
        {!wide && (
          <>
            <div className="absolute top-[310px] -left-2 pointer-events-none z-10">
              <BotanicalLeaf className="w-11 h-11" rotate={-35} opacity={0.9} />
            </div>
            <div className="absolute top-[330px] -right-2 pointer-events-none z-10">
              <BotanicalLeaf className="w-10 h-10" rotate={30} opacity={0.85} />
            </div>
          </>
        )}

        {/* Main Floating Card */}
        <main className={`relative z-20 mt-4 ${wide ? "px-4 sm:px-8" : "px-5 sm:px-6"}`}>
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.08 }}
            className={`w-full bg-white/95 backdrop-blur-md shadow-[0_15px_45px_rgba(0,0,0,0.06)] border border-white ${
              wide ? "rounded-3xl p-5 sm:p-8" : "rounded-[2.5rem] sm:rounded-[44px] p-6 sm:p-8"
            }`}
          >
            <div className="text-center mb-6">
              <h1 className="text-[28px] sm:text-[32px] font-black text-[#111827] tracking-tight leading-tight font-['Outfit']">
                {title}
                {accent ? (
                  <>
                    {" "}
                    <span className="text-[#8C6914]">{accent}</span>
                  </>
                ) : null}
              </h1>
              {subtitle && (
                <p
                  className={`text-[14px] text-[#64748b] font-medium leading-relaxed mx-auto mt-2 ${
                    wide ? "max-w-lg" : "max-w-[270px]"
                  }`}
                >
                  {subtitle}
                </p>
              )}
            </div>

            {children}
          </motion.div>
        </main>

        {/* Action Footer & Legal Links */}
        <footer className="relative z-20 text-center px-4 mt-5 space-y-3">
          {footer && <div className="text-[13px] sm:text-sm text-[#475569] font-medium">{footer}</div>}

          <p className="text-[12px] text-gray-500 font-medium leading-relaxed">
            By continuing, you agree to SwaadExpress&apos;s <br />
            <Link
              to="/food/restaurant/profile/terms"
              className="text-[#8C6914] font-bold underline hover:text-[#5E4710] mx-1"
            >
              Terms of Service
            </Link>
            &amp;
            <Link
              to="/food/restaurant/profile/privacy"
              className="text-[#8C6914] font-bold underline hover:text-[#5E4710] ml-1"
            >
              Privacy Policy
            </Link>
          </p>
        </footer>

        {/* Trust Badges */}
        <div className="relative z-20 flex items-center justify-center gap-5 sm:gap-6 mt-5 pb-2 text-gray-400 select-none">
          <div className="flex items-center gap-1.5 sm:gap-2">
            <div className="w-5 h-5 rounded-full border border-[#8C6914]/30 text-[#8C6914] flex items-center justify-center">
              <ShieldCheck className="w-3.5 h-3.5" />
            </div>
            <span className="text-[10px] sm:text-[11px] font-black uppercase tracking-wider text-gray-400">
              BUSINESS VERIFIED
            </span>
          </div>

          <div aria-hidden="true" className="h-4 w-px bg-gray-300" />

          <div className="flex items-center gap-1.5 sm:gap-2">
            <div className="w-5 h-5 rounded-full border border-[#8C6914]/30 text-[#8C6914] flex items-center justify-center">
              <Heart className="w-3.5 h-3.5" />
            </div>
            <span className="text-[10px] sm:text-[11px] font-black uppercase tracking-wider text-gray-400">
              PARTNER SUCCESS
            </span>
          </div>
        </div>

        <div aria-hidden="true" className="relative w-full h-8 overflow-hidden pointer-events-none opacity-40">
          <div className="absolute inset-0 bg-gradient-to-t from-[#FFE8DA] to-transparent" />
        </div>
      </div>

      {/* Seller Help & Support Modal */}
      <Dialog open={showSupportModal} onOpenChange={setShowSupportModal}>
        <DialogContent
          aria-describedby={undefined}
          className="w-[calc(100vw-32px)] max-w-md bg-white text-[#1e293b] rounded-3xl p-0 overflow-hidden border border-gray-100 shadow-2xl"
        >
          <DialogHeader className="px-5 py-4 border-b border-gray-100 pr-12">
            <DialogTitle className="text-base sm:text-lg font-bold text-gray-900 flex items-center gap-2">
              <Headphones className="w-5 h-5 text-[#8C6914]" />
              <span>Seller Partner Support</span>
            </DialogTitle>
          </DialogHeader>

          <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <a
                href={telHref(supportContact.supportPhone)}
                className="p-3 rounded-2xl bg-gray-50 hover:bg-gray-100 border border-gray-100 transition-colors flex items-center gap-2.5"
              >
                <div className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center shrink-0">
                  <Phone className="w-4 h-4" />
                </div>
                <div>
                  <p className="font-bold text-gray-900 text-xs">Seller Helpline</p>
                  <p className="text-[11px] text-gray-500">{supportContact.supportPhone}</p>
                </div>
              </a>

              <a
                href={whatsappUrl}
                target="_blank"
                rel="noreferrer"
                className="p-3 rounded-2xl bg-gray-50 hover:bg-gray-100 border border-gray-100 transition-colors flex items-center gap-2.5"
              >
                <div className="w-8 h-8 rounded-xl bg-[#25D366]/10 text-[#25D366] flex items-center justify-center shrink-0">
                  <MessageCircle className="w-4 h-4" />
                </div>
                <div>
                  <p className="font-bold text-gray-900 text-xs">WhatsApp Help</p>
                  <p className="text-[11px] text-gray-500">Instant Chat</p>
                </div>
              </a>
            </div>

            <div className="space-y-2 pt-1">
              <p className="font-bold text-gray-400 uppercase tracking-wider text-[10px]">
                Common Questions
              </p>

              <div className="p-2.5 rounded-xl bg-gray-50 border border-gray-100 space-y-1">
                <p className="font-semibold text-gray-900 text-xs">Registering a new shop?</p>
                <p className="text-gray-500 text-[11px] leading-relaxed">
                  Enter your 10-digit mobile number to verify via OTP, then add your shop details and location. Documents can also be uploaded later.
                </p>
              </div>

              <div className="p-2.5 rounded-xl bg-gray-50 border border-gray-100 space-y-1">
                <p className="font-semibold text-gray-900 text-xs">Staff member cannot log in?</p>
                <p className="text-gray-500 text-[11px] leading-relaxed">
                  Ask your shop owner to verify your registered mobile number and permissions under Seller &gt; Staff.
                </p>
              </div>
            </div>
          </div>

          <div className="p-3 border-t border-gray-100 bg-gray-50/50">
            <Button
              type="button"
              onClick={() => setShowSupportModal(false)}
              className="w-full bg-gold-gradient hover:brightness-105 text-[#17130B] font-bold h-9 rounded-xl text-xs transition-all border border-[#D4AF37]/40"
            >
              Close
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export function PhoneInputField({
  id,
  label = "Mobile Number",
  value,
  onChange,
  onBlur,
  error,
  inputRef,
  autoFocus = true,
  enterKeyHint = "done",
}) {
  const isValid = /^[6-9][0-9]{9}$/.test(value)
  const errorId = `${id}-error`

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between px-1">
        <label
          htmlFor={id}
          className="text-[11px] font-black uppercase tracking-[0.18em] text-[#8C6914]"
        >
          {label} <span aria-hidden="true" className="text-red-500">*</span>
        </label>
      </div>

      <div
        className={`w-full min-h-[52px] bg-white rounded-2xl border shadow-2xs px-4 py-3 flex items-center transition-all focus-within:ring-2 ${
          error
            ? "border-red-400 focus-within:border-red-500 focus-within:ring-red-500/15"
            : "border-gray-200/90 focus-within:border-[#8C6914]/70 focus-within:ring-[#8C6914]/10"
        }`}
      >
        <div className="flex items-center gap-2 shrink-0 select-none">
          <img
            src="https://flagcdn.com/w40/in.png"
            alt=""
            aria-hidden="true"
            className="w-5 h-auto rounded-[2px] shadow-xs object-cover"
          />
          <span className="text-base font-bold text-[#1f2937] tracking-tight">+91</span>
        </div>

        <div aria-hidden="true" className="h-6 w-px bg-gray-200 mx-3 shrink-0" />

        <input
          ref={inputRef}
          id={id}
          name="phone"
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint={enterKeyHint}
          pattern="[6-9][0-9]{9}"
          maxLength={10}
          required
          autoFocus={autoFocus}
          aria-invalid={error ? "true" : undefined}
          aria-describedby={error ? errorId : undefined}
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 10))}
          onBlur={onBlur}
          placeholder="00000 00000"
          className="flex-1 bg-transparent border-none outline-none text-[#111827] font-bold text-base tracking-wider placeholder:text-gray-300 placeholder:font-normal placeholder:tracking-widest min-w-0"
        />

        {value.length > 0 && (
          <div className="pl-1 shrink-0 flex items-center">
            {isValid ? (
              <CheckCircle2 aria-hidden="true" className="w-5 h-5 text-emerald-500 stroke-[2.5]" />
            ) : (
              <button
                type="button"
                aria-label="Clear mobile number"
                onClick={() => {
                  onChange("")
                  inputRef?.current?.focus()
                }}
                className="p-1.5 rounded-full text-gray-400 hover:text-gray-600 focus-visible:outline-2 focus-visible:outline-[#8C6914]"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        )}
      </div>

      {error && (
        <p id={errorId} role="alert" className="px-1 text-xs font-medium text-red-600">
          {error}
        </p>
      )}
    </div>
  )
}

export function PasswordInputField({
  id,
  label = "Password",
  value,
  onChange,
  onBlur,
  error,
  inputRef,
  autoComplete = "current-password",
  placeholder = "Enter your password",
  enterKeyHint = "done",
}) {
  const [showPassword, setShowPassword] = useState(false)
  const errorId = `${id}-error`

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between px-1">
        <label
          htmlFor={id}
          className="text-[11px] font-black uppercase tracking-[0.18em] text-[#8C6914]"
        >
          {label} <span aria-hidden="true" className="text-red-500">*</span>
        </label>
      </div>

      <div
        className={`w-full min-h-[52px] bg-white rounded-2xl border shadow-2xs px-4 py-3 flex items-center transition-all focus-within:ring-2 ${
          error
            ? "border-red-400 focus-within:border-red-500 focus-within:ring-red-500/15"
            : "border-gray-200/90 focus-within:border-[#8C6914]/70 focus-within:ring-[#8C6914]/10"
        }`}
      >
        <Lock aria-hidden="true" className="w-4 h-4 text-[#8C6914] shrink-0" />
        <div aria-hidden="true" className="h-6 w-px bg-gray-200 mx-3 shrink-0" />

        <input
          ref={inputRef}
          id={id}
          name="password"
          type={showPassword ? "text" : "password"}
          autoComplete={autoComplete}
          enterKeyHint={enterKeyHint}
          maxLength={72}
          required
          aria-invalid={error ? "true" : undefined}
          aria-describedby={error ? errorId : undefined}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          placeholder={placeholder}
          className="flex-1 bg-transparent border-none outline-none text-[#111827] font-semibold text-base placeholder:text-gray-300 placeholder:font-normal min-w-0"
        />

        <button
          type="button"
          aria-pressed={showPassword}
          aria-label={showPassword ? "Hide password" : "Show password"}
          onClick={() => setShowPassword((prev) => !prev)}
          className="p-1.5 rounded-full text-gray-400 hover:text-[#8C6914] transition-colors shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#8C6914]"
        >
          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      </div>

      {error && (
        <p id={errorId} role="alert" className="px-1 text-xs font-medium text-red-600">
          {error}
        </p>
      )}
    </div>
  )
}

export function PrimaryGoldButton({ busy, busyLabel = "Please wait...", children, className = "" }) {
  return (
    <button
      type="submit"
      disabled={Boolean(busy)}
      className={`w-full min-h-[54px] py-3.5 px-6 rounded-full font-bold text-[#17130B] text-[17px] tracking-wide bg-gold-gradient border border-[#D4AF37]/45 hover:brightness-105 active:scale-[0.98] shadow-[0_12px_28px_rgba(212,175,55,0.28)] disabled:opacity-60 disabled:shadow-none transition-all flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8C6914] ${className}`}
    >
      {busy ? (
        <>
          <Loader2 className="w-5 h-5 animate-spin" />
          <span>{busyLabel}</span>
        </>
      ) : (
        <>
          <span>{children}</span>
          <ArrowRight className="w-5 h-5 stroke-[2.8]" />
        </>
      )}
    </button>
  )
}

export const GoldLink = ({ to, children }) => (
  <Link to={to} className="font-bold text-[#8C6914] underline hover:text-[#5E4710]">
    {children}
  </Link>
)

export const PHONE = {
  type: "tel",
  inputMode: "numeric",
  pattern: "[6-9][0-9]{9}",
  title: "10-digit mobile number",
  maxLength: 10,
  autoComplete: "tel-national",
}
