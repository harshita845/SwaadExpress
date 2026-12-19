import MapPicker from "./MapPicker"
import { Card, Field, NumberInput, TextArea, TextInput, Uploader } from "./ui"

/** The parts of a shop's details. Used when a seller signs up, by the seller later on, and by the admin. */
const ADDRESS = { line: "", locality: "", city: "", state: "", pincode: "" }
const BANK = { accountHolder: "", accountNumber: "", ifsc: "", bankName: "", upiId: "" }
const DOCUMENTS = { tradeLicense: "", gstCertificate: "", idProof: "", fssaiLicense: "", other: "" }
export const DOCUMENT_NAMES = { tradeLicense: "Trade licence", gstCertificate: "GST certificate", idProof: "ID proof", fssaiLicense: "FSSAI licence", other: "Other document" }
export const NEW_SHOP = { shopName: "", ownerName: "", email: "", description: "", gstin: "", serviceRadiusKm: 5, logo: "", coverImage: "", address: ADDRESS, location: {}, bank: BANK, documents: DOCUMENTS }

const pick = (shape, from) => Object.fromEntries(Object.keys(shape).map((k) => [k, from?.[k] ?? ""]))
export const shopValues = (seller) => {
  const [lng, lat] = seller.location.coordinates
  return { ...pick(NEW_SHOP, seller), address: pick(ADDRESS, seller.address), bank: pick(BANK, seller.bank), documents: pick(DOCUMENTS, seller.documents), location: { lat, lng } }
}

/** `form` is a useForm whose values hold NEW_SHOP; `children` are extra fields for the first card. */
export function ShopFields({ form, children }) {
  const { values: v, set, bind } = form
  const inner = (group) => (field) => ({ value: v[group][field], onChange: (value) => set(group, { ...v[group], [field]: value }) })
  const address = inner("address")
  const bank = inner("bank")
  const doc = inner("documents")
  return (
    <div className="grid lg:grid-cols-2 gap-4 items-start">
      <div className="min-w-0 space-y-4">
        <Card title="Shop">
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Shop name" required><TextInput required maxLength={120} {...bind("shopName")} /></Field>
            <Field label="Owner's name" required><TextInput required maxLength={80} {...bind("ownerName")} /></Field>
            {children}
            <Field label="Email"><TextInput type="email" {...bind("email")} /></Field>
            <Field label="GSTIN"><TextInput maxLength={20} {...bind("gstin")} /></Field>
            <Field label="Description" className="sm:col-span-2"><TextArea maxLength={1000} {...bind("description")} /></Field>
            <Field group label="Logo"><Uploader folder="grocery/sellers" {...bind("logo")} /></Field>
            <Field group label="Cover picture"><Uploader folder="grocery/sellers" {...bind("coverImage")} /></Field>
          </div>
        </Card>
        <Card title="Bank details for payouts">
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Account holder"><TextInput {...bank("accountHolder")} /></Field>
            <Field label="Account number"><TextInput inputMode="numeric" {...bank("accountNumber")} /></Field>
            <Field label="IFSC"><TextInput maxLength={15} {...bank("ifsc")} /></Field>
            <Field label="Bank name"><TextInput {...bank("bankName")} /></Field>
            <Field label="UPI ID"><TextInput {...bank("upiId")} /></Field>
          </div>
        </Card>
      </div>
      <div className="min-w-0 space-y-4">
        <Card title="Location">
          <div className="space-y-3">
            <MapPicker value={v.location} onChange={(location) => set("location", location)} onAddress={(next) => set("address", { ...v.address, ...next })} radiusKm={v.serviceRadiusKm} />
            <Field label="Delivers within" required hint="Only customers inside this distance see the shop"><NumberInput required min="1" max="100" step="0.5" suffix="km" {...bind("serviceRadiusKm")} /></Field>
            <Field label="Address" required><TextInput required maxLength={300} {...address("line")} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Area"><TextInput {...address("locality")} /></Field>
              <Field label="City"><TextInput {...address("city")} /></Field>
              <Field label="State"><TextInput {...address("state")} /></Field>
              <Field label="PIN code"><TextInput inputMode="numeric" maxLength={10} {...address("pincode")} /></Field>
            </div>
          </div>
        </Card>
        <Card title="Documents">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {Object.entries(DOCUMENT_NAMES).map(([key, label]) => (
              <Field group key={key} label={label}><Uploader folder="grocery/documents" accept="image/*,application/pdf" {...doc(key)} /></Field>
            ))}
          </div>
        </Card>
      </div>
    </div>
  )
}
