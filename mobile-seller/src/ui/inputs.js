// The web's <select>, date/time inputs, <img> and file uploads, native.
import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import * as DocumentPicker from "expo-document-picker";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { Calendar, Camera, Check, ChevronDown, Clock, FileText, ImagePlus, Images, X } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, Linking, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { uploadFile } from "../api/seller";
import { SITE_ORIGIN } from "../config";
import { useAction } from "../lib/hooks";
import { Modal, Text, toast, ui, useCheck } from "./index";
import { colors, gold, radius, slate } from "./theme";

/** getMediaUrl of the web: absolute addresses stay, "/uploads/x.jpg" gets the site in front. */
export const mediaUrl = (src) => {
  if (!src) return "";
  const text = String(src);
  if (/^(https?:|data:|file:|content:)/i.test(text)) return text;
  return `${SITE_ORIGIN}${text.startsWith("/") ? "" : "/"}${text}`;
};

/* ---------- select ---------- */

/** options: [[value, label], ...]. Opens a list, like the phone's own select menu. `small` fits three in a row. */
export function Select({ value, onChange, options, disabled, required, small, style, accessibilityLabel }) {
  useCheck({ value, required, disabled, kind: "select" });
  const [open, setOpen] = useState(false);
  const current = options.find(([key]) => String(key) === String(value ?? ""));
  return (
    <>
      <Pressable
        accessibilityRole="combobox"
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{ disabled, expanded: open }}
        disabled={disabled}
        onPress={() => setOpen(true)}
        style={[ui.input, ui.inputRow, { justifyContent: "space-between" }, small && { paddingHorizontal: 8 }, disabled && ui.inputOff, style]}
      >
        <Text size={small ? 12 : 14} color={disabled ? slate[500] : slate[900]} numberOfLines={1} style={{ flex: 1, paddingVertical: 8 }}>{current ? current[1].trim() : ""}</Text>
        <ChevronDown size={16} color={slate[500]} />
      </Pressable>
      <Modal open={open} onClose={() => setOpen(false)} title={accessibilityLabel || "Choose"}>
        <View style={{ marginHorizontal: -8 }}>
          {options.map(([key, label]) => {
            const on = String(key) === String(value ?? "");
            return (
              <Pressable
                key={`${key}`}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                onPress={() => {
                  setOpen(false);
                  if (!on) onChange(String(key));
                }}
                style={({ pressed }) => [styles.option, (on || pressed) && { backgroundColor: gold[50] }]}
              >
                <Text size={15} weight={on ? 600 : 400} style={{ flex: 1 }}>{label}</Text>
                {on ? <Check size={18} color={gold[700]} /> : null}
              </Pressable>
            );
          })}
        </View>
      </Modal>
    </>
  );
}

/* ---------- dates and times ---------- */

const pad = (n) => String(n).padStart(2, "0");
const toKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const toTime = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const fromKey = (key, time = "12:00") => {
  const [y, m, d] = String(key).split("-").map(Number);
  const [h, mi] = String(time).split(":").map(Number);
  return new Date(y, (m || 1) - 1, d || 1, h || 0, mi || 0);
};
const showDate = (key) => {
  if (!key) return "";
  const [y, m, d] = key.split("-");
  return `${d}/${m}/${y}`;
};
const showTime = (time) => {
  if (!time) return "";
  const [h, m] = time.split(":").map(Number);
  return `${pad(h % 12 || 12)}:${pad(m)} ${h < 12 ? "am" : "pm"}`;
};

/**
 * type: "date" ("2026-12-17"), "time" ("09:30") or "datetime" ("2026-12-17T09:30"), the values of
 * the web's date, time and datetime-local inputs. min and max are in the same form.
 */
export function DateInput({ type = "date", value, onChange, min, max, required, disabled, placeholder = "", accessibilityLabel }) {
  useCheck({ value, required, disabled, min: type === "date" ? min : undefined, max: type === "date" ? max : undefined, kind: "date" });
  const [iosMode, setIosMode] = useState("");
  const [dayPart, timePart] = type === "datetime" ? String(value || "").split("T") : type === "date" ? [value, ""] : ["", value];
  const text = type === "date" ? showDate(value) : type === "time" ? showTime(value) : value ? `${showDate(dayPart)}, ${showTime(timePart)}` : "";
  const minDate = min ? fromKey(String(min).slice(0, 10), "00:00") : undefined;
  const maxDate = max ? fromKey(String(max).slice(0, 10), "23:59") : undefined;
  const base = value ? (type === "time" ? fromKey(toKey(new Date()), value) : fromKey(dayPart, timePart || "12:00")) : new Date();

  const pickTime = (day, start) => {
    DateTimePickerAndroid.open({
      value: start,
      mode: "time",
      is24Hour: false,
      onValueChange: (event, picked) => {
        if (!picked) return;
        onChange(type === "time" ? toTime(picked) : `${day}T${toTime(picked)}`);
      },
    });
  };
  const open = () => {
    if (Platform.OS !== "android") {
      setIosMode(type === "time" ? "time" : "date");
      return;
    }
    if (type === "time") {
      pickTime("", base);
      return;
    }
    DateTimePickerAndroid.open({
      value: base,
      mode: "date",
      minimumDate: minDate,
      maximumDate: maxDate,
      onValueChange: (event, picked) => {
        if (!picked) return;
        if (type === "date") onChange(toKey(picked));
        else pickTime(toKey(picked), fromKey(toKey(picked), timePart || toTime(new Date())));
      },
    });
  };
  const Icon = type === "time" ? Clock : Calendar;
  return (
    <>
      <Pressable disabled={disabled} onPress={open} accessibilityRole="button" accessibilityLabel={accessibilityLabel} style={[ui.input, ui.inputRow, { justifyContent: "space-between" }, disabled && ui.inputOff]}>
        <Text size={14} color={text ? slate[900] : slate[400]} style={{ paddingVertical: 8 }}>{text || placeholder || (type === "time" ? "--:--" : "dd/mm/yyyy")}</Text>
        <Icon size={16} color={slate[500]} />
      </Pressable>
      {iosMode ? (
        <DateTimePicker
          value={base}
          mode={iosMode}
          minimumDate={minDate}
          maximumDate={maxDate}
          onDismiss={() => setIosMode("")}
          onValueChange={(event, picked) => {
            setIosMode("");
            if (picked) onChange(type === "time" ? toTime(picked) : type === "date" ? toKey(picked) : `${toKey(picked)}T${timePart || "09:00"}`);
          }}
        />
      ) : null}
    </>
  );
}

/* ---------- pictures and files ---------- */

export function Picture({ src, size = 44, fit = "cover", style }) {
  const [failed, setFailed] = useState("");
  const box = [{ width: size, height: size }, styles.picture, style];
  if (src && failed !== src) {
    return <Image source={{ uri: mediaUrl(src) }} style={box} contentFit={fit} onError={() => setFailed(src)} recyclingKey={String(src)} />;
  }
  return (
    <View style={[box, { backgroundColor: gold[50], alignItems: "center", justifyContent: "center" }]}>
      <ImagePlus size={16} color={gold[300]} />
    </View>
  );
}

const TEN_MB = 10 * 1024 * 1024;

/**
 * One or more uploads. `value` is an address, or a list of them when `max` is more than 1.
 * `accept` "image/*" asks for a photo; with "application/pdf" a PDF can be chosen too.
 */
export function Uploader({ value, onChange, max = 1, accept = "image/*", folder, hint }) {
  const { busy, run } = useAction();
  const [choosing, setChoosing] = useState(false);
  const list = (Array.isArray(value) ? value : [value]).filter(Boolean);
  const room = max === 1 ? 1 : max - list.length;
  const give = (next) => onChange(max === 1 ? next[0] || "" : next);
  const send = async (assets) => {
    const files = assets.slice(0, room);
    if (!files.length) return;
    if (files.some((f) => (f.fileSize || f.size || 0) > TEN_MB)) {
      toast.error("Choose files smaller than 10 MB");
      return;
    }
    const urls = await run(() => Promise.all(files.map((f) => uploadFile(f, folder))));
    if (urls) give(max === 1 ? urls : [...list, ...urls]);
  };
  const fromCamera = async () => {
    setChoosing(false);
    const { granted } = await ImagePicker.requestCameraPermissionsAsync();
    if (!granted) {
      toast.error("Allow the camera in the phone's settings to take a photo");
      return;
    }
    const result = await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.8 });
    if (!result.canceled) send(result.assets);
  };
  const fromGallery = async () => {
    setChoosing(false);
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8, allowsMultipleSelection: room > 1, selectionLimit: room });
    if (!result.canceled) send(result.assets);
  };
  const fromFiles = async () => {
    setChoosing(false);
    const result = await DocumentPicker.getDocumentAsync({ type: ["application/pdf", "image/*"], multiple: room > 1, copyToCacheDirectory: true });
    if (!result.canceled) send(result.assets);
  };
  const pdf = accept.includes("pdf");
  return (
    <View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {list.map((url) => (
          <View key={url}>
            <Pressable accessibilityLabel="Open file" onPress={() => Linking.openURL(mediaUrl(url)).catch(() => {})}>
              {/\.pdf($|\?)/i.test(url) ? (
                <View style={[styles.tile, { borderStyle: "solid", borderWidth: 1, borderColor: colors.border }]}><FileText size={24} color={gold[600]} /></View>
              ) : (
                <Picture src={url} size={80} />
              )}
            </Pressable>
            <Pressable accessibilityLabel="Remove" onPress={() => give(list.filter((u) => u !== url))} style={styles.remove} hitSlop={6}>
              <X size={12} color="#FFFFFF" />
            </Pressable>
          </View>
        ))}
        {(max === 1 ? !list.length : list.length < max) ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Upload" disabled={Boolean(busy)} onPress={() => setChoosing(true)} style={styles.tile}>
            {busy ? <ActivityIndicator color={gold[700]} /> : (
              <>
                <ImagePlus size={20} color={gold[700]} />
                <Text size={12} color={gold[700]}>Upload</Text>
              </>
            )}
          </Pressable>
        ) : null}
      </View>
      {hint ? <Text size={12} color={slate[500]} style={{ marginTop: 4 }}>{hint}</Text> : null}
      <Modal open={choosing} onClose={() => setChoosing(false)} title="Upload">
        <ScrollView>
          <ChoiceRow icon={Camera} label="Take a photo" onPress={fromCamera} />
          <ChoiceRow icon={Images} label="Choose from gallery" onPress={fromGallery} />
          {pdf ? <ChoiceRow icon={FileText} label="Choose a PDF or file" onPress={fromFiles} /> : null}
        </ScrollView>
      </Modal>
    </View>
  );
}

function ChoiceRow({ icon: Icon, label, onPress }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.option, pressed && { backgroundColor: gold[50] }]}>
      <Icon size={20} color={gold[700]} />
      <Text size={15} weight={500}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  option: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 8, paddingVertical: 12, borderRadius: radius.lg },
  picture: { borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: "#FFFFFF" },
  tile: { width: 80, height: 80, borderRadius: radius.lg, borderWidth: 2, borderStyle: "dashed", borderColor: gold[300], backgroundColor: "#FDFBF5", alignItems: "center", justifyContent: "center", gap: 4 },
  remove: { position: "absolute", top: -6, right: -6, borderRadius: 999, backgroundColor: colors.ink, padding: 4 },
});
