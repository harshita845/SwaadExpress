import { useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"
import { ArrowLeft } from "lucide-react"
import api, { API_ENDPOINTS } from "@food/api"
import { BASE } from "../api"

const CONFIG = {
  terms: {
    pageKey: "terms_seller",
    fallbackEndpoint: API_ENDPOINTS.ADMIN.TERMS_PUBLIC,
    title: "Seller Terms of Service",
    heading: "Terms of Service — SwaadExpress Seller",
    fallbackHtml: `
      <p>These Terms of Service govern your use of the SwaadExpress Seller Panel and SwaadExpress Seller mobile app as a registered grocery, kirana, or retail partner.</p>
      <h3>1. Store Onboarding &amp; Catalog Accuracy</h3>
      <p>You are responsible for keeping your store details, operating hours, stock availability, MRP/selling prices, and product descriptions accurate and compliant with applicable laws.</p>
      <h3>2. Order Acceptance &amp; Fulfilment</h3>
      <p>Accepted orders must be packed promptly and handed over to the assigned delivery partner with accurate items and quantities.</p>
      <h3>3. Payouts &amp; Settlements</h3>
      <p>Order earnings are settled to your verified bank account after applicable platform fees, commissions, and return/refund adjustments.</p>
      <h3>4. Account Suspension</h3>
      <p>SwaadExpress may pause or deactivate accounts that violate quality, safety, or policy standards.</p>
    `,
  },
  privacy: {
    pageKey: "privacy_seller",
    fallbackEndpoint: API_ENDPOINTS.ADMIN.PRIVACY_PUBLIC,
    title: "Seller Privacy Policy",
    heading: "Privacy Policy — SwaadExpress Seller",
    fallbackHtml: `
      <p>This Privacy Policy explains how SwaadExpress collects, uses, and protects information from Seller Partners using the SwaadExpress Seller Panel and mobile app.</p>
      <h3>1. Information We Collect</h3>
      <p>We collect store owner and staff contact details (name, mobile number, email), shop address and map coordinates, business/KYC documents, bank/UPI payout details, product catalog, and order/POS records.</p>
      <h3>2. How We Use Information</h3>
      <p>Your information is used to verify your shop, route nearby customer grocery orders, send real-time order alerts and push notifications, and process payouts.</p>
      <h3>3. Data Security &amp; Retention</h3>
      <p>We protect your credentials and business records with access controls and encryption in transit. You may request account deletion or support via Seller Partner Support.</p>
    `,
  },
}

/** Public Seller legal pages (/seller/terms and /seller/privacy). */
export default function LegalPage({ kind = "terms" }) {
  const navigate = useNavigate()
  const cfg = CONFIG[kind] || CONFIG.terms
  const [loading, setLoading] = useState(true)
  const [doc, setDoc] = useState({ title: cfg.heading, content: "", updatedAt: "" })

  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        let res = await api.get(`/food/pages/${cfg.pageKey}`).catch(() => null)
        if (!res?.data?.data?.content) {
          res = await api.get(cfg.fallbackEndpoint).catch(() => null)
        }
        const payload = res?.data?.data
        if (alive && res?.data?.success && payload?.content) {
          setDoc({
            title: payload.title || cfg.heading,
            content: payload.content,
            updatedAt: payload.updatedAt || "",
          })
        }
      } finally {
        if (alive) setLoading(false)
      }
    })()
    return () => { alive = false }
  }, [cfg.pageKey, cfg.fallbackEndpoint, cfg.heading])

  const back = () => (window.history.length > 1 ? navigate(-1) : navigate(`${BASE}/login`, { replace: true }))

  return (
    <div className="min-h-screen bg-[#FAF7EE] text-slate-900">
      <header className="sticky top-0 z-30 border-b border-[#ECE5D3] bg-[#0F0C07] px-4 py-3 text-white">
        <div className="mx-auto flex max-w-3xl items-center gap-3">
          <button type="button" onClick={back} aria-label="Back" className="rounded-lg p-1.5 text-[#F3D27A] hover:bg-white/10">
            <ArrowLeft className="h-5 w-5" />
          </button>
          <h1 className="text-base font-bold text-white">{cfg.title}</h1>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-6">
        <div className="rounded-2xl border border-[#ECE5D3] bg-white p-6 shadow-sm space-y-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900">{doc.title}</h2>
            <p className="mt-1 text-xs text-slate-500">
              Last updated: {(doc.updatedAt ? new Date(doc.updatedAt) : new Date()).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}
            </p>
          </div>
          {loading ? (
            <p className="text-sm text-slate-500">Loading...</p>
          ) : (
            <div
              className="prose prose-sm max-w-none text-sm text-slate-700 leading-relaxed"
              dangerouslySetInnerHTML={{ __html: doc.content || cfg.fallbackHtml }}
            />
          )}
        </div>
      </main>
    </div>
  )
}
