// Lets a customer attach a few photos (web: Grocery/user/Photos.jsx). `onBusy` tells the form
// to wait for the upload.
import * as ImagePicker from "expo-image-picker";
import { ImagePlus, X } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { uploadGroceryPhoto } from "../../api/grocery";
import { toast } from "../ui/Toast";
import { Picture } from "./ui";

export default function Photos({ value, onChange, max = 4, onBusy }) {
  const [busy, setBusy] = useState(false);
  const add = async () => {
    let result;
    try {
      result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        quality: 0.8,
        allowsMultipleSelection: max - value.length > 1,
        selectionLimit: max - value.length,
      });
    } catch {
      toast.error("Failed to open gallery");
      return;
    }
    const assets = (result.canceled ? [] : result.assets || []).slice(0, max - value.length);
    if (!assets.length) return;
    setBusy(true);
    onBusy?.(true);
    try {
      const urls = [];
      for (const asset of assets) urls.push(await uploadGroceryPhoto(asset));
      onChange([...value, ...urls]);
    } catch (err) {
      toast.error(err.message || "The file could not be uploaded");
    } finally {
      setBusy(false);
      onBusy?.(false);
    }
  };
  return (
    <View style={styles.row}>
      {value.map((src) => (
        <View key={src}>
          <Picture src={src} fit="cover" style={styles.photo} />
          <Pressable onPress={() => onChange(value.filter((v) => v !== src))} accessibilityRole="button" accessibilityLabel="Remove photo" hitSlop={6} style={styles.remove}>
            <X size={12} color="#ffffff" />
          </Pressable>
        </View>
      ))}
      {value.length < max ? (
        <Pressable onPress={add} disabled={busy} accessibilityRole="button" accessibilityLabel="Add photos" style={styles.add}>
          {busy ? <ActivityIndicator color="#B8902A" /> : <ImagePlus size={20} color="#B8902A" />}
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  photo: { width: 64, height: 64, borderRadius: 12 },
  remove: { position: "absolute", right: -6, top: -6, backgroundColor: "#000000", borderRadius: 999, padding: 4 },
  add: { width: 64, height: 64, borderRadius: 12, borderWidth: 2, borderStyle: "dashed", borderColor: "rgba(212,175,55,0.6)", alignItems: "center", justifyContent: "center" },
});
