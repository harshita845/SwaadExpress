import { useEffect, useId, useRef, useState } from "react"
import { Link } from "react-router-dom"
import { ArrowLeft, ChevronLeft, ChevronRight, FileText, ImagePlus, Inbox, Loader2, Search, X } from "lucide-react"
import { Button as BaseButton } from "@food/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@food/components/ui/dialog"
import { Switch } from "@food/components/ui/switch"
import { cn } from "@food/utils/utils"
import { getMediaUrl } from "@/shared/utils/media"
import { toast } from "sonner"
import { uploadFile } from "./api"
import { STATUS, count } from "./format"
import { useAction } from "./hooks"

/* ---------- page frame ---------- */

export function Page({ title, subtitle, back, actions, children }) {
  return (
    <div className="p-4 lg:p-6">
      <div className="max-w-7xl mx-auto space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            {back && (
              <Link to={back} aria-label="Back" className="p-2 rounded-lg border border-border bg-white text-slate-600 hover:bg-gold-50 hover:text-gold-700 shrink-0">
                <ArrowLeft className="w-4 h-4" />
              </Link>
            )}
            <div className="min-w-0">
              <h1 className="text-lg font-bold leading-tight text-slate-900 break-words">{title}</h1>
              {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
            </div>
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
        {children}
      </div>
    </div>
  )
}

export function Card({ title, actions, className, children, flush = false }) {
  return (
    <section className={cn("min-w-0 bg-white rounded-xl border border-border shadow-sm", className)}>
      {title && (
        <header className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4">
          <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
          {actions}
        </header>
      )}
      <div className={flush ? "pt-3" : "p-4"}>{children}</div>
    </section>
  )
}

export function Button({ busy, children, disabled, type = "button", className, ...props }) {
  if (props.asChild) return <BaseButton {...props} className={className}>{children}</BaseButton> // a link: exactly one child
  const lightGold = !props.variant || props.variant === "default"
  return (
    <BaseButton type={type} disabled={disabled || Boolean(busy)} {...props} className={cn(lightGold && "bg-gold-gradient text-[#17130B] border border-[#D4AF37]/40 hover:brightness-105 font-bold", className)}>
      {busy ? <Loader2 className="animate-spin" /> : null}
      {children}
    </BaseButton>
  )
}

const TONES = {
  gold: "bg-gold-100 text-gold-800 border-gold-200",
  bronze: "bg-purple-100 text-purple-700 border-purple-200",
  amber: "bg-amber-50 text-amber-800 border-amber-200",
  green: "bg-green-50 text-green-700 border-green-200",
  red: "bg-red-50 text-red-700 border-red-200",
  gray: "bg-slate-100 text-slate-600 border-slate-200",
}
export function Pill({ status, label, tone }) {
  const [text, color] = STATUS[status] || [status, "gray"]
  return <span className={cn("inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-semibold whitespace-nowrap", TONES[tone || color])}>{label || text}</span>
}

export function Stat({ label, value, hint, to, tone }) {
  const body = (
    <>
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className={cn("mt-1 text-2xl font-bold text-slate-900", tone === "alert" && "text-gold-700")}>{value}</p>
      {hint && <p className="mt-0.5 text-xs text-slate-500">{hint}</p>}
    </>
  )
  const box = "block bg-white rounded-xl border border-border shadow-sm p-4"
  return to ? <Link to={to} className={cn(box, "hover:border-gold-400 hover:shadow-md")}>{body}</Link> : <div className={box}>{body}</div>
}

/** Label and value rows on detail pages. */
export function Facts({ rows }) {
  return (
    <dl className="space-y-2 text-sm">
      {rows.filter((r) => r && r[1] !== undefined && r[1] !== null && r[1] !== "" && r[1] !== false).map(([label, value, strong]) => (
        <div key={label} className="flex justify-between gap-4">
          <dt className="text-slate-500 shrink-0">{label}</dt>
          <dd className={cn("text-right text-slate-900 break-words min-w-0", strong && "font-bold")}>{value}</dd>
        </div>
      ))}
    </dl>
  )
}

/* ---------- loading, empty, error ---------- */

export const Spinner = () => <div className="flex justify-center py-16" role="status" aria-label="Loading"><Loader2 className="w-7 h-7 animate-spin text-gold-500" /></div>

export const Empty = ({ title = "Nothing here yet", children }) => (
  <div className="flex flex-col items-center gap-2 py-12 px-4 text-center">
    <Inbox className="w-9 h-9 text-gold-300" />
    <p className="font-semibold text-slate-700">{title}</p>
    {children && <div className="text-sm text-slate-500 max-w-md">{children}</div>}
  </div>
)

/** Shows the page once its data is there; until then the spinner or the reason it failed. */
export function Loaded({ query, children }) {
  if (query.data) return children(query.data)
  if (query.loading) return <Spinner />
  return (
    <Card>
      <Empty title="This could not be loaded">
        <p className="mb-3">{query.error}</p>
        <Button variant="outline" onClick={query.reload}>Try again</Button>
      </Empty>
    </Card>
  )
}

/* ---------- lists ---------- */

/** columns: [{ title, cell: (row) => node, right, className }] */
export function Table({ columns, rows, rowKey = (r) => r._id, onRow, empty, rowClass }) {
  if (!rows.length) return empty || <Empty />
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-y border-border bg-gold-50/60 text-left text-xs font-semibold text-slate-600">
            {columns.map((c, i) => <th key={i} scope="col" className={cn("px-4 py-2.5 whitespace-nowrap", c.right && "text-right")}>{c.title}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((row) => (
            <tr key={rowKey(row)} onClick={onRow ? () => onRow(row) : undefined} className={cn(onRow && "cursor-pointer hover:bg-gold-50/50", rowClass?.(row))}>
              {columns.map((c, i) => <td key={i} className={cn("px-4 py-3 align-middle text-slate-700", c.right && "text-right tabular-nums", c.className)}>{c.cell(row)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function Pager({ data, onPage }) {
  if (!data || data.totalPages <= 1) return data?.total ? <p className="px-4 py-3 text-xs text-slate-500">{count(data.total)} in total</p> : null
  const first = (data.page - 1) * data.limit + 1
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3 border-t border-border">
      <p className="text-xs text-slate-500">{first} to {Math.min(data.total, data.page * data.limit)} of {count(data.total)}</p>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" disabled={data.page <= 1} onClick={() => onPage(data.page - 1)}><ChevronLeft />Previous</Button>
        <Button variant="outline" size="sm" disabled={data.page >= data.totalPages} onClick={() => onPage(data.page + 1)}>Next<ChevronRight /></Button>
      </div>
    </div>
  )
}

/** A card with filters on top, then the rows and the pager of a useQuery over a paged list. */
export function ListCard({ query, columns, filters, onPage, onRow, empty, rowClass, renderCard }) {
  return (
    <Card flush>
      {filters && <div className="flex flex-wrap items-end gap-2.5 md:gap-3 px-3 md:px-4 pb-3 pt-1">{filters}</div>}
      <Loaded query={query}>
        {(data) => (
          <div className={cn("transition-opacity", query.loading && "opacity-50")}>
            {renderCard ? (
              <>
                <div className="md:hidden divide-y divide-border border-t border-border">
                  {data.items.length ? data.items.map((row) => (
                    <div key={row._id} onClick={onRow ? () => onRow(row) : undefined} className={cn("px-3 py-3", onRow && "cursor-pointer active:bg-gold-50/60", rowClass?.(row))}>
                      {renderCard(row)}
                    </div>
                  )) : (empty || <Empty />)}
                </div>
                <div className="hidden md:block">
                  <Table columns={columns} rows={data.items} onRow={onRow} empty={empty} rowClass={rowClass} />
                </div>
              </>
            ) : (
              <Table columns={columns} rows={data.items} onRow={onRow} empty={empty} rowClass={rowClass} />
            )}
            <Pager data={data} onPage={onPage} />
          </div>
        )}
      </Loaded>
    </Card>
  )
}

export function Tabs({ value, onChange, tabs }) {
  return (
    <div className="flex gap-1 overflow-x-auto scrollbar-hide rounded-xl border border-border bg-white p-1" role="tablist">
      {tabs.map(([key, label, badge]) => (
        <button
          key={key} type="button" role="tab" aria-selected={value === key} onClick={() => onChange(key)}
          className={cn("px-3 py-1.5 rounded-lg text-sm font-semibold whitespace-nowrap", value === key ? "bg-primary text-white" : "text-slate-600 hover:bg-gold-50")}
        >
          {label}{badge ? <span className={cn("ml-1.5 rounded-full px-1.5 text-xs", value === key ? "bg-white/25" : "bg-gold-100 text-gold-800")}>{badge}</span> : null}
        </button>
      ))}
    </div>
  )
}

/* ---------- inputs ---------- */

export const inputClass = "w-full rounded-lg border border-input bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-gold-400 focus:border-gold-400 disabled:bg-slate-50 disabled:text-slate-500"

/** `group` is for uploaders and pickers, which hold several controls of their own. */
export function Field({ label, hint, required, className, group = false, children }) {
  const Wrapper = group ? "div" : "label"
  return (
    <Wrapper className={cn("block", className)}>
      {label && <span className="block mb-1 text-xs font-semibold text-slate-600">{label}{required && <span className="text-red-600"> *</span>}</span>}
      {children}
      {hint && <span className="block mt-1 text-xs text-slate-500">{hint}</span>}
    </Wrapper>
  )
}

// Every field has a name, as browsers ask for; a page may give its own.
export function TextInput({ value, onChange, className, ...props }) {
  const name = useId()
  return <input name={name} {...props} value={value ?? ""} onChange={(e) => onChange(e.target.value)} className={cn(inputClass, className)} />
}
export function TextArea({ value, onChange, rows = 3, className, ...props }) {
  const name = useId()
  return <textarea name={name} {...props} rows={rows} value={value ?? ""} onChange={(e) => onChange(e.target.value)} className={cn(inputClass, className)} />
}
export const NumberInput = ({ prefix, suffix, className, ...props }) => (
  <span className="relative block">
    {prefix && <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-500">{prefix}</span>}
    <TextInput type="number" inputMode="decimal" min="0" step="any" onWheel={(e) => e.currentTarget.blur()} {...props} className={cn(prefix && "pl-7", suffix && "pr-14", className)} />
    {suffix && <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-500">{suffix}</span>}
  </span>
)
/** options: [[value, label], ...] */
export function Select({ value, onChange, options, className, ...props }) {
  const name = useId()
  return (
    <select name={name} {...props} value={value ?? ""} onChange={(e) => onChange(e.target.value)} className={cn(inputClass, "pr-8", className)}>
      {options.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
    </select>
  )
}
export function Toggle({ checked, onChange, label, hint, disabled }) {
  const name = useId()
  return (
    <label className="flex items-center justify-between gap-4 py-1 cursor-pointer">
      {label && <span className="min-w-0"><span className="block text-sm font-medium text-slate-800">{label}</span>{hint && <span className="block text-xs text-slate-500">{hint}</span>}</span>}
      <Switch name={name} checked={Boolean(checked)} onCheckedChange={onChange} disabled={disabled} aria-label={label} className="data-[state=checked]:bg-gold-500" />
    </label>
  )
}

/** Waits until typing stops before searching. */
export function SearchBox({ value, onChange, placeholder = "Search", className }) {
  const [text, setText] = useState(value || "")
  const sent = useRef(value || "")
  const send = useRef(onChange)
  useEffect(() => { send.current = onChange })
  useEffect(() => {
    if ((value || "") !== sent.current) { sent.current = value || ""; setText(value || "") }
  }, [value])
  useEffect(() => {
    if (text.trim() === sent.current) return undefined
    const timer = setTimeout(() => { sent.current = text.trim(); send.current(text.trim()) }, 350)
    return () => clearTimeout(timer)
  }, [text])
  return (
    <div className={cn("relative flex-1 min-w-52", className)}>
      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
      <input type="search" name="search" value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} aria-label={placeholder} className={cn(inputClass, "pl-9")} />
    </div>
  )
}

/* ---------- pictures and files ---------- */

export function Picture({ src, alt = "", className }) {
  const [failed, setFailed] = useState("")
  return src && failed !== src
    ? <img src={getMediaUrl(src)} alt={alt} loading="lazy" onError={() => setFailed(src)} className={cn("w-11 h-11 rounded-lg border border-border object-cover bg-white shrink-0", className)} />
    : <span className={cn("w-11 h-11 rounded-lg border border-border bg-gold-50 flex items-center justify-center shrink-0", className)}><ImagePlus className="w-4 h-4 text-gold-300" /></span>
}

/** One or more uploads. `value` is an address, or a list of them when `max` is more than 1. */
export function Uploader({ value, onChange, max = 1, accept = "image/*", folder, hint }) {
  const { busy, run } = useAction()
  const list = (Array.isArray(value) ? value : [value]).filter(Boolean)
  const give = (next) => onChange(max === 1 ? next[0] || "" : next)
  const add = async (event) => {
    const files = [...event.target.files].slice(0, max === 1 ? 1 : max - list.length)
    event.target.value = ""
    if (!files.length) return
    if (files.some((f) => f.size > 10 * 1024 * 1024)) { toast.error("Choose files smaller than 10 MB"); return }
    const urls = await run(() => Promise.all(files.map((f) => uploadFile(f, folder))))
    if (urls) give(max === 1 ? urls : [...list, ...urls])
  }
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {list.map((url) => (
          <div key={url} className="relative">
            <a href={getMediaUrl(url)} target="_blank" rel="noreferrer">
              {/\.pdf($|\?)/i.test(url)
                ? <span className="w-20 h-20 rounded-lg border border-border bg-gold-50 flex items-center justify-center"><FileText className="w-6 h-6 text-gold-600" /></span>
                : <Picture src={url} className="w-20 h-20" />}
            </a>
            <button type="button" aria-label="Remove" onClick={() => give(list.filter((u) => u !== url))} className="absolute -top-1.5 -right-1.5 rounded-full bg-ink text-white p-1"><X className="w-3 h-3" /></button>
          </div>
        ))}
        {(max === 1 ? !list.length : list.length < max) && (
          <label className="w-20 h-20 rounded-lg border-2 border-dashed border-gold-300 bg-gold-50/50 flex flex-col items-center justify-center gap-1 text-xs text-gold-700 cursor-pointer hover:bg-gold-50">
            {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : <><ImagePlus className="w-5 h-5" />Upload</>}
            <input type="file" name="file" accept={accept} multiple={max > 1} disabled={Boolean(busy)} onChange={add} className="sr-only" />
          </label>
        )}
      </div>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  )
}

/* ---------- windows ---------- */

export function Modal({ open, onClose, title, subtitle, children, footer, wide = false }) {
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) onClose() }}>
      <DialogContent
        aria-describedby={undefined}
        // The address suggestions of the map live outside the window; picking one must not close it.
        onInteractOutside={(e) => { if (e.target.closest?.(".pac-container, [data-sonner-toaster]")) e.preventDefault() }}
        className={cn("grocery-window z-[90] w-[calc(100vw-2rem)] p-0 flex flex-col max-h-[90dvh]", wide ? "max-w-3xl sm:max-w-3xl" : "max-w-lg")}
      >
        <div className="px-5 pt-5 pb-3 pr-14 border-b border-border">
          <DialogTitle>{title}</DialogTitle>
          {subtitle && <DialogDescription className="mt-1">{subtitle}</DialogDescription>}
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 px-5 py-3 border-t border-border">{footer}</div>}
      </DialogContent>
    </Dialog>
  )
}

/** A form in a window. `onSave` returns false to keep it open. */
export function FormModal({ open, onClose, title, subtitle, onSave, saveLabel = "Save", wide, busy, danger, children }) {
  return (
    <Modal open={open} onClose={onClose} title={title} subtitle={subtitle} wide={wide}>
      <form onSubmit={(e) => { e.preventDefault(); onSave() }} className="space-y-4">
        {children}
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant={danger ? "destructive" : "default"} busy={busy}>{saveLabel}</Button>
        </div>
      </form>
    </Modal>
  )
}

/**
 * A button that asks first. With `ask`, a line of text is collected and passed to `onConfirm`.
 * ask: { label, required, placeholder }
 */
export function ConfirmButton({ title, body, ask, confirmLabel, onConfirm, done, danger, children, ...button }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState("")
  const { busy, run } = useAction()
  const confirm = async () => {
    if (await run(() => onConfirm(text.trim()), { done })) setOpen(false)
  }
  return (
    <>
      <Button variant={danger ? "destructive" : "default"} {...button} className={cn(danger && button.variant && "text-red-700 hover:bg-red-50 hover:text-red-700", button.className)} onClick={(e) => { e.stopPropagation(); setText(""); setOpen(true) }}>{children}</Button>
      {/* React events bubble through the window to the row behind it */}
      <span onClick={(e) => e.stopPropagation()}>
        <Modal open={open} onClose={() => setOpen(false)} title={title}>
          <form onSubmit={(e) => { e.preventDefault(); confirm() }} className="space-y-4">
            {body && <div className="text-sm text-slate-600">{body}</div>}
            {ask && <Field label={ask.label} required={ask.required}><TextArea rows={2} value={text} onChange={setText} required={ask.required} placeholder={ask.placeholder} maxLength={300} autoFocus /></Field>}
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setOpen(false)}>Go back</Button>
              <Button type="submit" variant={danger ? "destructive" : "default"} busy={busy}>{confirmLabel || children}</Button>
            </div>
          </form>
        </Modal>
      </span>
    </>
  )
}
