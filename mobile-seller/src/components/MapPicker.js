// Grocery/shared/MapPicker.jsx: search, tap the map or drag the pin. The web's Places Autocomplete
// becomes the same Places API over REST, limited to India; react-native-maps draws the map.
import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import MapView, { Circle, Marker, PROVIDER_GOOGLE } from "react-native-maps";
import { GOOGLE_MAPS_API_KEY } from "../config";
import { Field, Grid, NumberInput, SearchBox, Text, ui } from "../ui";
import { amber, colors, radius } from "../ui/theme";

const INDIA = { latitude: 22.9734, longitude: 78.6569, latitudeDelta: 25, longitudeDelta: 25 };
const part = (components, type) => components?.find((c) => c.types?.includes(type))?.longText || "";
const round = (n) => Number(n.toFixed(6));

async function suggest(input) {
  const res = await fetch("https://places.googleapis.com/v1/places:autocomplete", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": GOOGLE_MAPS_API_KEY },
    body: JSON.stringify({ input, includedRegionCodes: ["in"] }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json?.error?.message || "Search failed");
  return (json.suggestions || []).map((s) => s.placePrediction).filter(Boolean).map((p) => ({ id: p.placeId, text: p.text?.text || "" }));
}

async function details(id) {
  const res = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(id)}`, {
    headers: { "X-Goog-Api-Key": GOOGLE_MAPS_API_KEY, "X-Goog-FieldMask": "formattedAddress,addressComponents,location" },
  });
  const json = await res.json();
  if (!res.ok || !json.location) throw new Error("Place not found");
  return json;
}

export default function MapPicker({ value, onChange, onAddress, radiusKm }) {
  const map = useRef(null);
  const [query, setQuery] = useState("");
  const [options, setOptions] = useState([]);
  const [problem, setProblem] = useState(GOOGLE_MAPS_API_KEY ? "" : "The map could not be loaded. Type the latitude and longitude instead.");
  const hasPoint = Number.isFinite(value?.lat) && Number.isFinite(value?.lng);
  const { lat, lng } = value || {};

  useEffect(() => {
    if (!query || !GOOGLE_MAPS_API_KEY) return undefined;
    let gone = false;
    suggest(query).then((list) => !gone && setOptions(list)).catch(() => !gone && setOptions([]));
    return () => {
      gone = true;
    };
  }, [query]);

  const pick = ({ latitude, longitude }) => onChange({ lat: round(latitude), lng: round(longitude) });
  const choose = async (option) => {
    setOptions([]);
    setQuery("");
    try {
      const place = await details(option.id);
      pick(place.location);
      // Zoom in on the found place, as the web does on its first point.
      map.current?.animateToRegion({ ...place.location, latitudeDelta: 0.03, longitudeDelta: 0.03 }, 300);
      const c = place.addressComponents;
      onAddress?.({
        line: place.formattedAddress || option.text, locality: part(c, "sublocality") || part(c, "neighborhood"), city: part(c, "locality"),
        state: part(c, "administrative_area_level_1"), pincode: part(c, "postal_code"),
      });
    } catch {
      setProblem("That place could not be found. Tap the map instead.");
    }
  };
  const typed = (field) => (text) => onChange({ ...value, [field]: text === "" || text === "-" ? undefined : Number(text) });

  return (
    <View style={{ gap: 12 }}>
      {GOOGLE_MAPS_API_KEY ? (
        <View style={{ gap: 8 }}>
          <SearchBox value={query} onChange={setQuery} placeholder="Search the address, or tap the map" />
          {query && options.length ? (
            <View style={[ui.input, { paddingHorizontal: 0, paddingVertical: 4 }]}>
              {options.map((o) => (
                <Pressable key={o.id} onPress={() => choose(o)} style={({ pressed }) => [{ paddingHorizontal: 12, paddingVertical: 10 }, pressed && { backgroundColor: "#FBF7EB" }]}>
                  <Text size={14}>{o.text}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          <View style={styles.map}>
            <MapView
              ref={map}
              provider={PROVIDER_GOOGLE}
              style={StyleSheet.absoluteFill}
              initialRegion={hasPoint ? { latitude: lat, longitude: lng, latitudeDelta: 0.03, longitudeDelta: 0.03 } : INDIA}
              onPress={(e) => pick(e.nativeEvent.coordinate)}
              toolbarEnabled={false}
              onMapReady={() => setProblem("")}
            >
              {hasPoint ? <Marker coordinate={{ latitude: lat, longitude: lng }} draggable onDragEnd={(e) => pick(e.nativeEvent.coordinate)} /> : null}
              {hasPoint && Number(radiusKm) > 0 ? <Circle center={{ latitude: lat, longitude: lng }} radius={Number(radiusKm) * 1000} strokeColor="#B8902A" strokeWidth={1} fillColor="rgba(212,175,55,0.15)" /> : null}
            </MapView>
          </View>
        </View>
      ) : null}
      {problem ? <Text size={14} color={amber[800]}>{problem}</Text> : null}
      <Grid>
        <Field label="Latitude" required><NumberInput min="-90" max="90" required value={lat ?? ""} onChange={typed("lat")} /></Field>
        <Field label="Longitude" required><NumberInput min="-180" max="180" required value={lng ?? ""} onChange={typed("lng")} /></Field>
      </Grid>
    </View>
  );
}

const styles = StyleSheet.create({
  map: { height: 256, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: "#FBF7EB", overflow: "hidden" },
});
