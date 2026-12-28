import { useState } from "react"
import { ImagePlus, Loader2, X } from "lucide-react"
import { toast } from "sonner"
import { uploadFile } from "../shared/api"
import { Picture } from "./ui"

/** Lets a customer attach a few photos. `onBusy` tells the form to wait for the upload. */
export default function Photos({ value, onChange, max = 4, onBusy }) {
  const [busy, setBusy] = useState(false)
  const add = async (event) => {
    const files = [...event.target.files].filter((f) => f.type.startsWith("image/")).slice(0, max - value.length)
    event.target.value = ""
    if (!files.length) return
    setBusy(true)
    onBusy?.(true)
    try {
      const urls = []
      for (const file of files) urls.push(await uploadFile(file, "grocery/customers"))
      onChange([...value, ...urls])
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusy(false)
      onBusy?.(false)
    }
  }
  return (
    <div className="flex flex-wrap gap-2.5">
      {value.map((src) => (
        <span key={src} className="relative">
          <Picture src={src} fit="object-cover" className="h-16 w-16 rounded-xl" />
          <button type="button" aria-label="Remove photo" onClick={() => onChange(value.filter((v) => v !== src))} className="absolute -right-1.5 -top-1.5 rounded-full bg-black p-1 text-white"><X className="h-3 w-3" /></button>
        </span>
      ))}
      {value.length < max && (
        <label className="flex h-16 w-16 cursor-pointer items-center justify-center rounded-xl border-2 border-dashed border-[#D4AF37]/60 text-[#B8902A]">
          {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <ImagePlus className="h-5 w-5" />}
          <input type="file" name="photos" accept="image/*" multiple disabled={busy} onChange={add} className="sr-only" aria-label="Add photos" />
        </label>
      )}
    </div>
  )
}
