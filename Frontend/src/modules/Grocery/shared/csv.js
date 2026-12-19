import { downloadFile } from "@/shared/utils/downloadUtils"

/** A name starting with = or + would run as a formula in a spreadsheet, so it gets a quote mark. */
const cell = (value) => {
  const text = typeof value === "string" && /^[=+\-@\t\r]/.test(value) ? `'${value}` : String(value ?? "")
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

/** Saves rows (lists of values) as a CSV file. The first character tells Excel the file is UTF-8. */
export const downloadCsv = (filename, rows) =>
  downloadFile({ data: `﻿${rows.map((r) => r.map(cell).join(",")).join("\r\n")}`, filename: `${filename}.csv`, type: "text/csv;charset=utf-8" })
