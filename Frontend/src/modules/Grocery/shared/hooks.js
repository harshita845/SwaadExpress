import { useCallback, useEffect, useRef, useState } from "react"
import { useSearchParams } from "react-router-dom"
import { toast } from "sonner"

/**
 * Loads data and keeps it fresh. `load` runs again when `deps` change, every `every` ms while the
 * tab is visible, and when `event` fires on the window. Answers that arrive out of order are dropped.
 */
export function useQuery(load, deps = [], { every = 0, event = "" } = {}) {
  const [state, setState] = useState({ data: null, loading: true, error: "" })
  const latest = useRef(0)
  const loader = useRef(load)
  useEffect(() => { loader.current = load })

  const run = useCallback(async (quiet = false) => {
    const turn = ++latest.current
    if (!quiet) setState((s) => ({ ...s, loading: true, error: "" }))
    try {
      const data = await loader.current()
      if (turn === latest.current) setState({ data, loading: false, error: "" })
    } catch (err) {
      // A failed background refresh keeps what is on screen.
      if (turn === latest.current) setState((s) => (quiet && s.data ? { ...s, loading: false } : { ...s, loading: false, error: err.message }))
    }
  }, [])

  // eslint-disable-next-line react-hooks/exhaustive-deps -- the caller lists what the request depends on
  useEffect(() => { run() }, deps)
  useEffect(() => () => { latest.current += 1 }, [])
  useEffect(() => {
    const refresh = () => { if (!document.hidden) run(true) }
    const timer = every ? setInterval(refresh, every) : null
    if (event) window.addEventListener(event, refresh)
    return () => {
      if (timer) clearInterval(timer)
      if (event) window.removeEventListener(event, refresh)
    }
  }, [every, event, run])

  return { ...state, reload: () => run(true), setData: (data) => setState({ data, loading: false, error: "" }) }
}

/** Filters kept in the address bar, so Back returns to the same list. Changing one goes to page 1. */
export function useFilters(defaults = {}) {
  const [params, setParams] = useSearchParams()
  const filters = { page: "1", ...defaults, ...Object.fromEntries(params) }
  const setFilters = (changes) => setParams((current) => {
    const next = { ...Object.fromEntries(current), ...("page" in changes ? {} : { page: "" }), ...changes }
    return Object.fromEntries(Object.entries(next).filter(([key, value]) => {
      if (value === null || value === undefined) return false
      // An emptied filter is only worth keeping in the address when the default is not empty.
      return value === "" ? key !== "page" && Boolean(defaults[key]) : String(value) !== String(defaults[key] ?? "")
    }))
  }, { replace: true })
  return [filters, setFilters]
}

/** Runs a save or a click: one at a time, with a message for success and failure. */
export function useAction() {
  const [busy, setBusy] = useState("")
  const running = useRef(false)
  const run = async (work, { done, key = "busy" } = {}) => {
    if (running.current) return undefined
    running.current = true
    setBusy(key)
    try {
      const result = await work()
      if (done) toast.success(done)
      return result ?? true
    } catch (err) {
      toast.error(err.message || "Something went wrong")
      return false
    } finally {
      running.current = false
      setBusy("")
    }
  }
  return { busy, run }
}

/** Form state: values, a setter per field, and whether anything was changed. */
export function useForm(initial) {
  const [values, setValues] = useState(initial)
  const [dirty, setDirty] = useState(false)
  const set = (field, value) => { setDirty(true); setValues((v) => ({ ...v, [field]: value })) }
  const reset = useCallback((next) => { setDirty(false); setValues(next) }, [])
  const bind = (field) => ({ value: values[field] ?? "", onChange: (value) => set(field, value) })
  return { values, set, bind, reset, dirty }
}
