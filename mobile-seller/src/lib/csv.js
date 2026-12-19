// Grocery/shared/csv.js. The web downloads the file; the phone writes it to the app's cache and
// opens the share sheet (save to Files or Drive, send on WhatsApp or mail).
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { toast } from "../ui/Toast";

/** A name starting with = or + would run as a formula in a spreadsheet, so it gets a quote mark. */
const cell = (value) => {
  const text = typeof value === "string" && /^[=+\-@\t\r]/.test(value) ? `'${value}` : String(value ?? "");
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/** Saves rows (lists of values) as a CSV file. The first character tells Excel the file is UTF-8. */
export async function downloadCsv(filename, rows) {
  try {
    const file = new File(Paths.cache, `${filename.replace(/[^\w.-]+/g, "-")}.csv`);
    if (file.exists) file.delete();
    file.create();
    file.write(`﻿${rows.map((r) => r.map(cell).join(",")).join("\r\n")}`);
    if (!(await Sharing.isAvailableAsync())) throw new Error("Sharing is not available on this phone");
    await Sharing.shareAsync(file.uri, { mimeType: "text/csv", dialogTitle: filename, UTI: "public.comma-separated-values-text" });
  } catch (err) {
    toast.error("The file could not be saved", { description: err?.message });
  }
}
