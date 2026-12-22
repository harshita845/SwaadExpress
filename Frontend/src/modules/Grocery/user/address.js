/** Saved addresses come from the food app; these turn one into what grocery checkout needs. */
export const addressId = (address) => address?.id || address?._id || ""

export function pointOf(address) {
  const [lng, lat] = address?.location?.coordinates || []
  return Number.isFinite(Number(lat)) && Number.isFinite(Number(lng)) && (lat || lng) ? { lat: Number(lat), lng: Number(lng) } : null
}

export const addressText = (address) => [address?.additionalDetails, address?.street, address?.city, address?.zipCode].filter(Boolean).join(", ")

/** Turns the active header location into an address object for grocery cart/checkout. */
export function fromEffectiveLocation(loc) {
  const lat = Number(loc?.latitude)
  const lng = Number(loc?.longitude)
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || (!lat && !lng)) return null
  const label = String(loc?.label || loc?.area || loc?.mainTitle || "Current location").trim().slice(0, 30)
  const line = String(loc?.formattedAddress || loc?.address || [loc?.additionalDetails, loc?.street, loc?.area, loc?.city].filter(Boolean).join(", ") || "Pinned location").trim().slice(0, 500)
  return {
    id: "__current__",
    label,
    street: line,
    additionalDetails: "",
    city: String(loc?.city || "").trim().slice(0, 80),
    zipCode: String(loc?.pincode || loc?.zipCode || loc?.postalCode || "").trim().slice(0, 10),
    phone: String(loc?.phone || "").trim().slice(0, 20),
    location: { type: "Point", coordinates: [lng, lat] },
  }
}

/** True when two coordinates are close enough to be the same delivery spot (~250m). */
export function sameSpot(a, b) {
  if (!a || !b) return false
  return Math.abs(a.lat - b.lat) < 0.0025 && Math.abs(a.lng - b.lng) < 0.0025
}

export const toDelivery = (address, profile) => ({
  ...pointOf(address),
  label: address.label || "Home",
  name: profile?.name || "",
  phone: address.phone || profile?.phone || "",
  line: [address.additionalDetails, address.street].filter(Boolean).join(", ") || address.city || "Pinned location",
  city: address.city || "",
  pincode: address.zipCode || "",
})
