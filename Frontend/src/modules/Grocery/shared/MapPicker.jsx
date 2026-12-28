import { useEffect, useRef, useState } from "react"
import { loadGoogleMaps } from "@food/utils/googleMapsLoader"
import { mapsClass } from "@food/utils/mapsCompat"
import { Field, NumberInput, inputClass } from "./ui"

const INDIA = { lat: 22.9734, lng: 78.6569 }
const part = (components, type) => components?.find((c) => c.types.includes(type))?.long_name || ""

/**
 * Picks a shop's place: search, tap the map or drag the pin. `onAddress` gets the parts of a
 * searched address. Without a map key the two number boxes still work.
 */
export default function MapPicker({ value, onChange, onAddress, radiusKm }) {
  const box = useRef(null)
  const search = useRef(null)
  const parts = useRef({})
  const live = useRef({})
  const [problem, setProblem] = useState("")
  useEffect(() => { live.current = { onChange, onAddress } })
  const hasPoint = Number.isFinite(value?.lat) && Number.isFinite(value?.lng)

  useEffect(() => {
    let gone = false
    loadGoogleMaps().then((google) => {
      if (gone || !box.current) return
      const { Map, Marker, Circle } = google.maps
      const map = new Map(box.current, { center: INDIA, zoom: 5, streetViewControl: false, mapTypeControl: false, fullscreenControl: false })
      const marker = new Marker({ map, draggable: true, visible: false })
      const circle = new Circle({ map, visible: false, strokeColor: "#B8902A", strokeWeight: 1, fillColor: "#D4AF37", fillOpacity: 0.15, clickable: false })
      const pick = (latLng) => live.current.onChange({ lat: Number(latLng.lat().toFixed(6)), lng: Number(latLng.lng().toFixed(6)) })
      map.addListener("click", (e) => pick(e.latLng))
      marker.addListener("dragend", (e) => pick(e.latLng))
      const complete = new (mapsClass("places.Autocomplete"))(search.current, { componentRestrictions: { country: "in" }, fields: ["geometry", "address_components", "formatted_address"] })
      complete.addListener("place_changed", () => {
        const place = complete.getPlace()
        if (!place?.geometry?.location) return
        pick(place.geometry.location)
        const c = place.address_components
        live.current.onAddress?.({
          line: place.formatted_address || "", locality: part(c, "sublocality") || part(c, "neighborhood"), city: part(c, "locality"),
          state: part(c, "administrative_area_level_1"), pincode: part(c, "postal_code"),
        })
      })
      parts.current = { map, marker, circle }
      setProblem("ready")
    }).catch(() => { if (!gone) setProblem("The map could not be loaded. Type the latitude and longitude instead.") })
    return () => { gone = true }
  }, [])

  const { lat, lng } = value || {}
  useEffect(() => {
    const { map, marker, circle } = parts.current
    if (!map || !hasPoint) return
    const point = { lat, lng }
    const first = !marker.getVisible()
    marker.setPosition(point)
    marker.setVisible(true)
    circle.setCenter(point)
    circle.setRadius((Number(radiusKm) || 0) * 1000)
    circle.setVisible(Number(radiusKm) > 0)
    if (first) map.setZoom(13)
    if (first || !map.getBounds()?.contains(point)) map.panTo(point)
  }, [lat, lng, hasPoint, radiusKm, problem])

  const typed = (field) => (text) => onChange({ ...value, [field]: text === "" ? undefined : Number(text) })
  return (
    <div className="space-y-3">
      <div className={problem && problem !== "ready" ? "hidden" : "space-y-2"}>
        {/* Enter picks a suggestion; it must not send the form */}
        <input ref={search} name="address" className={inputClass} placeholder="Search the address, or tap the map" aria-label="Search address" onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault() }} />
        <div ref={box} className="h-64 rounded-lg border border-border bg-gold-50" />
      </div>
      {problem && problem !== "ready" && <p className="text-sm text-amber-800">{problem}</p>}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Latitude" required><NumberInput min="-90" max="90" required value={lat ?? ""} onChange={typed("lat")} /></Field>
        <Field label="Longitude" required><NumberInput min="-180" max="180" required value={lng ?? ""} onChange={typed("lng")} /></Field>
      </div>
    </div>
  )
}
