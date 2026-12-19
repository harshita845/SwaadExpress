/** Saved addresses come from the food app; these turn one into what grocery checkout needs. */
export const addressId = (address) => address?.id || address?._id || ""

export function pointOf(address) {
  const [lng, lat] = address?.location?.coordinates || []
  return Number.isFinite(Number(lat)) && Number.isFinite(Number(lng)) && (lat || lng) ? { lat: Number(lat), lng: Number(lng) } : null
}

export const addressText = (address) => [address?.additionalDetails, address?.street, address?.city, address?.zipCode].filter(Boolean).join(", ")

export const toDelivery = (address, profile) => ({
  ...pointOf(address),
  label: address.label || "Home",
  name: profile?.name || "",
  phone: address.phone || profile?.phone || "",
  line: [address.additionalDetails, address.street].filter(Boolean).join(", ") || address.city || "Pinned location",
  city: address.city || "",
  pincode: address.zipCode || "",
})
