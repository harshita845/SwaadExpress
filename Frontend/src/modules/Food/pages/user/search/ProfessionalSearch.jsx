import { useState, useMemo, useRef, useEffect, useCallback } from "react"
import { useSearchParams, Link, useNavigate } from "react-router-dom"
import { 
  ArrowLeft, Star, Clock, Search, SlidersHorizontal, 
  ChevronDown, Bookmark, BadgePercent, Mic, Grid2x2,
  X, Utensils, Store, Loader2, History, MapPin, Leaf, Check
} from "lucide-react"
import { Card, CardContent } from "@food/components/ui/card"
import { Button } from "@food/components/ui/button"
import { Input } from "@food/components/ui/input"
import { useAppLocation } from "@food/hooks/useAppLocation"
import { searchAPI, getPublicCategories } from "@/services/api"
import { motion, AnimatePresence } from "framer-motion"
import { createPortal } from "react-dom"
import OptimizedImage from "@food/components/OptimizedImage"
import { useVoiceSearch } from "@food/hooks/useVoiceSearch"
import PremiumLoader from "./PremiumLoader"
import HeroMediaStrip from "@food/components/user/home/HeroMediaStrip"
import { calculateDistance } from "@food/utils/common"
import { getRestaurantAvailabilityStatus } from "@food/utils/restaurantAvailability"
import { readScopedValue, writeScopedValue } from "@food/utils/appStorage"

// Simple in-memory session cache to provide instant loads on re-visits
const sessionSearchCache = new Map();
const sessionCategoriesCache = new Map();

// Helper to resolve media URLs consistently
const getMediaUrl = (url) => {
  if (!url || typeof url !== 'string') return null;
  if (url.startsWith('http')) return url;
  
  // Use VITE_API_BASE_URL to derive the backend origin
  const apiBase = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api/v1";
  const origin = apiBase.split('/api/v1')[0];
  
  return `${origin}${url.startsWith('/') ? url : '/' + url}`;
};

// Debounce hook for real-time search
function useDebounce(value, delay) {
  const [debouncedValue, setDebouncedValue] = useState(value)
  useEffect(() => {
    const handler = setTimeout(() => setDebouncedValue(value), delay)
    return () => clearTimeout(handler)
  }, [value, delay])
  return debouncedValue
}

const SEARCH_HISTORY_KEY = "professional_search_history_v1"
const SEARCH_HISTORY_SCOPE = "search"
const SEARCH_HISTORY_NAME = "professional-history"

const readSearchHistory = () => {
  const scoped = readScopedValue(SEARCH_HISTORY_SCOPE, SEARCH_HISTORY_NAME, { fallback: null })
  if (Array.isArray(scoped)) return scoped.filter((item) => typeof item === "string").slice(0, 5)

  try {
    const legacy = localStorage.getItem(SEARCH_HISTORY_KEY)
    if (!legacy) return []
    const parsed = JSON.parse(legacy)
    const normalized = Array.isArray(parsed) ? parsed.filter((item) => typeof item === "string").slice(0, 5) : []
    writeScopedValue(SEARCH_HISTORY_SCOPE, SEARCH_HISTORY_NAME, normalized)
    localStorage.removeItem(SEARCH_HISTORY_KEY)
    return normalized
  } catch {
    return []
  }
}

const persistSearchHistory = (history) => {
  const normalized = Array.isArray(history) ? history.filter((item) => typeof item === "string").slice(0, 5) : []
  writeScopedValue(SEARCH_HISTORY_SCOPE, SEARCH_HISTORY_NAME, normalized)
}


export default function ProfessionalSearch() {
  const [searchParams, setSearchParams] = useSearchParams()
  const initialQuery = searchParams.get("q") || ""
  const navigate = useNavigate()
  const { location: userCoords, zoneId } = useAppLocation()
  
  const [query, setQuery] = useState(initialQuery)
  const debouncedQuery = useDebounce(query, 500)
  
  const [results, setResults] = useState({ restaurants: [], dishes: [] })
  const [loading, setLoading] = useState(false)
  const { isListening, startListening, stopListening } = useVoiceSearch((transcript) => {
    setQuery(transcript)
    addToHistory(transcript)
  })

  // Auto-start voice search if voice=true in URL
  useEffect(() => {
    if (searchParams.get("voice") === "true") {
      // Start listening on next tick to ensure component is fully mounted
      setTimeout(() => {
        startListening()
      }, 100)
      
      // Clean up URL parameter
      const newParams = new URLSearchParams(searchParams)
      newParams.delete("voice")
      setSearchParams(newParams, { replace: true })
    }
  }, [searchParams, setSearchParams, startListening])
  const [categories, setCategories] = useState([])
  const [selectedCategoryId, setSelectedCategoryId] = useState(searchParams.get("cat") || null)
  const [history, setHistory] = useState([])
  const [selectedDish, setSelectedDish] = useState(null)
  const [searchMode, setSearchMode] = useState("restaurants") // "restaurants" | "items"
  const [sortBy, setSortBy] = useState("relevance")
  const [sortOpen, setSortOpen] = useState(false)
  const [phIndex, setPhIndex] = useState(0)
  const placeholderWords = useMemo(() => ["Burgers", "Biryani", "Pizza", "Thali", "Paneer", "Noodles"], [])
  useEffect(() => {
    const t = setInterval(() => setPhIndex((i) => (i + 1) % placeholderWords.length), 2200)
    return () => clearInterval(t)
  }, [placeholderWords.length])

  // Load search history
  useEffect(() => {
    setHistory(readSearchHistory())
    fetchCategories()
  }, [zoneId])

  const fetchCategories = async () => {
    const cacheKey = String(zoneId || 'global');
    if (sessionCategoriesCache.has(cacheKey)) {
      setCategories(sessionCategoriesCache.get(cacheKey));
      return;
    }
    try {
      const payload = (await getPublicCategories(zoneId || null)) || {}
      if (Array.isArray(payload.categories) || Array.isArray(payload)) {
        const categories = Array.isArray(payload.categories) ? payload.categories : payload;
        sessionCategoriesCache.set(cacheKey, categories);
        setCategories(categories)
      }
    } catch (err) {
      console.error("Failed to fetch categories", err)
    }
  }

  const addToHistory = (term) => {
    const newHistory = [term, ...history.filter(h => h !== term)].slice(0, 5)
    setHistory(newHistory)
    persistSearchHistory(newHistory)
  }

  const performSearch = useCallback(async (searchTerm, catId) => {
    // Empty query: backend returns the zone's restaurants (shown as "Top Restaurant Results")
    const cacheKey = `${searchTerm}-${catId}-${zoneId}`;
    if (sessionSearchCache.has(cacheKey)) {
      setResults(sessionSearchCache.get(cacheKey));
      return; // instant load
    }
    
    setLoading(true)
    try {
      const res = await searchAPI.unifiedSearch({
        q: searchTerm,
        categoryId: catId,
        lat: userCoords?.latitude,
        lng: userCoords?.longitude,
        zoneId
      })
      
      if (res.data?.success) {
        // Grouping results into Restaurants and potential Dishes
        const all = res.data.data.restaurants || []
        const parsedResults = {
          restaurants: all.filter(r => r.matchType === 'restaurant' || !r.matchType),
          dishes: all.filter(r => r.matchType === 'food')
        };
        sessionSearchCache.set(cacheKey, parsedResults);
        setResults(parsedResults);
      }
    } catch (err) {
      console.error("Search failed", err)
    } finally {
      setLoading(false)
    }
  }, [userCoords, zoneId])

  useEffect(() => {
    performSearch(debouncedQuery, selectedCategoryId)
    const params = {}
    if (debouncedQuery) params.q = debouncedQuery
    if (selectedCategoryId) params.cat = selectedCategoryId
    setSearchParams(params, { replace: true })
  }, [debouncedQuery, selectedCategoryId, performSearch, setSearchParams])

  // Auto-scroll to selected category on load or when category changes
  useEffect(() => {
    if (selectedCategoryId && categories.length > 0) {
      setTimeout(() => {
        const el = document.getElementById(`cat-${selectedCategoryId}`);
        if (el && el.parentElement) {
          const container = el.parentElement;
          const containerCenter = container.offsetWidth / 2;
          const elementCenter = el.offsetLeft + (el.offsetWidth / 2);
          container.scrollTo({
            left: elementCenter - containerCenter,
            behavior: 'smooth'
          });
        }
      }, 150);
    }
  }, [selectedCategoryId, categories]);

  const SORT_OPTIONS = [
    { id: "relevance", label: "Relevance" },
    { id: "rating", label: "Rating" },
    { id: "time", label: "Delivery time" },
    { id: "distance", label: "Distance" },
  ]
  const distanceOf = (r) => (userCoords?.latitude && r.location?.coordinates
    ? calculateDistance(userCoords.latitude, userCoords.longitude, r.location.coordinates[1], r.location.coordinates[0])
    : Number.POSITIVE_INFINITY)
  const minutesOf = (r) => {
    const m = String(r.estimatedDeliveryTime || "").match(/\d+/)
    return m ? Number(m[0]) : Number.POSITIVE_INFINITY
  }
  const sortList = (list) => {
    const arr = [...list]
    if (sortBy === "rating") arr.sort((a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0))
    if (sortBy === "time") arr.sort((a, b) => minutesOf(a) - minutesOf(b))
    if (sortBy === "distance") arr.sort((a, b) => distanceOf(a) - distanceOf(b))
    return arr
  }
  // Restaurants tab also lists restaurants that matched through one of their dishes
  const restaurantList = useMemo(() => {
    const seen = new Set()
    const out = []
    for (const r of [...results.restaurants, ...results.dishes]) {
      const key = String(r.originalRestaurantId || r.slug || r._id)
      if (seen.has(key)) continue
      seen.add(key)
      out.push(r)
    }
    return sortList(out)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [results, sortBy, userCoords])
  const dishList = useMemo(() => sortList(results.dishes),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [results, sortBy, userCoords])
  const areaOf = (r) => r.location?.area || r.area || r.location?.city || r.city || ""

  // Speech Recognition Implementation
  const handleVoiceSearch = () => {
    if (isListening) {
      stopListening()
    } else {
      startListening()
    }
  }

  const handleClear = () => {
    setQuery("")
    setSelectedCategoryId(null)
    setSearchParams({}, { replace: true })
    setResults({ restaurants: [], dishes: [] })
  }

  const handleCategoryClick = (id, e) => {
    // Scroll the clicked element to center reliably
    if (e && e.currentTarget && e.currentTarget.parentElement) {
        const el = e.currentTarget;
        const container = el.parentElement;
        const containerCenter = container.offsetWidth / 2;
        const elementCenter = el.offsetLeft + (el.offsetWidth / 2);
        
        container.scrollTo({
          left: elementCenter - containerCenter,
          behavior: 'smooth'
        });
    }

    const newCat = selectedCategoryId === id ? null : id
    setSelectedCategoryId(newCat)
    if (newCat) {
        setSearchParams({ ...Object.fromEntries(searchParams), cat: newCat }, { replace: true })
    } else {
        const p = Object.fromEntries(searchParams)
        delete p.cat
        setSearchParams(p, { replace: true })
    }
  }

  return (
    <div className="min-h-screen bg-[#FAF8F3] dark:bg-zinc-950">
      {/* Header */}
      <div className="sticky top-0 z-50 bg-[#FAF8F3]/90 dark:bg-zinc-950/90 backdrop-blur-xl px-4 pt-4 pb-3">
        <div className="max-w-3xl mx-auto flex items-center gap-3">
          <button
            onClick={() => navigate(-1)}
            aria-label="Back"
            className="w-12 h-12 shrink-0 flex items-center justify-center rounded-full bg-[#F6EDCF] dark:bg-zinc-800 text-[#8C6914] hover:bg-[#EEDBA0] transition-all active:scale-90"
          >
            <ArrowLeft className="w-5 h-5" strokeWidth={2.5} />
          </button>

          <div className="flex-1 relative h-14 rounded-full bg-white dark:bg-zinc-900 border-2 border-[#B8902A] shadow-[0_10px_28px_-14px_rgba(140,105,20,0.75)] focus-within:shadow-[0_0_0_4px_rgba(212,175,55,0.22),0_10px_28px_-14px_rgba(140,105,20,0.75)] transition-shadow flex items-center pl-4 pr-2">
            <Search className="w-5 h-5 text-[#8C6914] shrink-0" strokeWidth={2.5} />
            <div className="relative flex-1 h-full ml-3">
              {!query && (
                <div className="pointer-events-none absolute inset-0 flex items-center text-[15px] text-gray-400 overflow-hidden">
                  <span>Search&nbsp;</span>
                  <AnimatePresence mode="wait">
                    <motion.span
                      key={phIndex}
                      initial={{ y: 10, opacity: 0 }}
                      animate={{ y: 0, opacity: 1 }}
                      exit={{ y: -10, opacity: 0 }}
                      transition={{ duration: 0.25 }}
                    >
                      "{placeholderWords[phIndex]}"
                    </motion.span>
                  </AnimatePresence>
                </div>
              )}
              <input
                autoFocus
                aria-label="Search dishes or restaurants"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value)
                  if (e.target.value && selectedCategoryId) {
                    setSelectedCategoryId(null)
                  }
                }}
                onKeyDown={(e) => { if (e.key === "Enter" && query.trim()) addToHistory(query.trim()) }}
                className="absolute inset-0 w-full h-full bg-transparent outline-none focus:outline-none focus-visible:outline-none border-0 text-[15px] text-gray-900 dark:text-white caret-[#8C6914]"
              />
            </div>
            {query && (
              <button onClick={handleClear} aria-label="Clear search" className="p-2 text-gray-400 hover:text-gray-600 transition-colors">
                <X className="w-4 h-4" />
              </button>
            )}
            <div className="w-[1px] h-6 bg-[#ECE5D3] dark:bg-zinc-700 mx-1" />
            <button
              onClick={handleVoiceSearch}
              aria-label="Voice search"
              className={`p-2 rounded-full transition-all active:scale-95 ${isListening ? 'bg-[#F6EDCF] text-[#8C6914] animate-pulse' : 'text-[#8C6914]'}`}
            >
              <Mic className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Restaurants / Items switch */}
        <div className="max-w-3xl mx-auto mt-4 grid grid-cols-2 gap-1.5 p-1.5 rounded-[22px] bg-[#F1ECDF] dark:bg-zinc-900" role="tablist" aria-label="Search in">
          {[
            { id: "restaurants", title: "Search Restaurants", sub: "Find your favorite restaurant", Icon: Store },
            { id: "items", title: "Search Items", sub: "Find your favorite food", Icon: Utensils },
          ].map(({ id, title, sub, Icon }) => {
            const active = searchMode === id
            return (
              <button
                key={id}
                role="tab"
                aria-selected={active}
                onClick={() => setSearchMode(id)}
                className={`relative rounded-[18px] px-2 py-3 text-left transition-colors duration-300 ${active ? 'text-[#0B0B0B]' : 'text-gray-700 dark:text-gray-300 hover:text-[#8C6914]'}`}
              >
                {active && (
                  <motion.span
                    layoutId="search-mode-pill"
                    className="absolute inset-0 rounded-[18px] bg-[linear-gradient(135deg,#F3D27A_0%,#D4AF37_45%,#B8902A_100%)] shadow-[0_10px_22px_-12px_rgba(140,105,20,0.9)]"
                    transition={{ type: "spring", stiffness: 420, damping: 34 }}
                  />
                )}
                <span className="relative flex items-center justify-center gap-1.5 whitespace-nowrap text-[13px] min-[400px]:text-[14px] sm:text-[15px] font-bold">
                  <Icon className="w-4 h-4 sm:w-[18px] sm:h-[18px] shrink-0" strokeWidth={2.2} />
                  {title}
                </span>
                <span className={`relative block text-center text-[10.5px] sm:text-[11px] mt-0.5 truncate ${active ? 'text-[#2A2010]' : 'text-gray-500 dark:text-gray-400'}`}>{sub}</span>
              </button>
            )
          })}
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-4 pb-10">
        {/* Hero video / slides from the home page (admin's fest banners) */}
        <HeroMediaStrip className="mt-1 mb-4" />

        {/* Recent searches */}
        {!query && history.length > 0 && (
          <div className="mt-2 mb-4">
             <h3 className="text-[11px] font-black text-gray-400 uppercase tracking-widest mb-2 px-1">Recent Searches</h3>
             <div className="flex flex-wrap gap-2 px-1">
                {history.map((term, i) => (
                  <button
                    key={i}
                    onClick={() => {
                      setQuery(term)
                      setSelectedCategoryId(null)
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-zinc-900 border border-[#ECE5D3] dark:border-zinc-800 rounded-xl text-[12px] font-bold text-gray-600 dark:text-zinc-400 hover:border-[#D4AF37] transition-all shadow-sm"
                  >
                    <History className="w-3.5 h-3.5 text-[#B8902A]" />
                    {term}
                  </button>
                ))}
             </div>
          </div>
        )}

        {/* Categories */}
        {!query && categories.filter(cat => cat.image).length > 0 && (
          <div className="mb-2">
            <div className="flex overflow-x-auto gap-3 py-2 snap-x snap-mandatory hide-scrollbar -mx-4 px-4" style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}>
              {categories
                .filter(cat => cat.image)
                .slice(0, 15)
                .map((cat) => (
                <button
                  id={`cat-${cat._id}`}
                  key={cat._id}
                  onClick={(e) => handleCategoryClick(cat._id, e)}
                  className="flex flex-col items-center group transition-all active:scale-95 snap-start shrink-0 w-16"
                >
                  <div className={`relative w-16 h-16 rounded-full mb-1.5 transition-all duration-300 shrink-0 p-[2px] ${selectedCategoryId === cat._id ? 'bg-[linear-gradient(135deg,#F3D27A,#8C6914)] shadow-md' : 'bg-transparent border border-[#ECE5D3]'}`}>
                    <div className="w-full h-full rounded-full overflow-hidden bg-white dark:bg-zinc-950 border-2 border-[#FAF8F3]">
                       <OptimizedImage
                         src={getMediaUrl(cat.image)}
                         alt={cat.name}
                         className="w-full h-full object-cover rounded-full transition-transform duration-500 group-hover:scale-105"
                       />
                    </div>
                  </div>
                  <span className={`text-[10px] font-bold text-center px-0.5 w-full line-clamp-2 leading-tight ${selectedCategoryId === cat._id ? 'text-[#8C6914]' : 'text-gray-600 dark:text-zinc-400'}`} style={{ wordBreak: 'break-word' }}>
                    {cat.name}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Results header + sort */}
        <div className="flex items-center justify-between gap-3 mt-3 mb-4 px-1">
          <h2 className="text-[17px] sm:text-lg font-black text-gray-900 dark:text-white min-w-0 truncate">
            {searchMode === "restaurants"
              ? (query || selectedCategoryId ? "Restaurant Results" : "Top Restaurant Results")
              : "Item Results"}
            <span className="font-medium text-gray-400"> ({searchMode === "restaurants" ? restaurantList.length : dishList.length})</span>
          </h2>
          <div className="relative shrink-0">
            <button
              onClick={() => setSortOpen((o) => !o)}
              aria-haspopup="listbox"
              aria-expanded={sortOpen}
              className="flex items-center gap-1 text-[13px] text-gray-500 dark:text-gray-400 py-1.5"
            >
              Sort by <span className="font-bold text-[#8C6914] dark:text-[#E6C35C]">{SORT_OPTIONS.find((o) => o.id === sortBy)?.label}</span>
              <ChevronDown className={`w-4 h-4 text-[#8C6914] transition-transform ${sortOpen ? 'rotate-180' : ''}`} />
            </button>
            <AnimatePresence>
              {sortOpen && (
                <motion.ul
                  role="listbox"
                  initial={{ opacity: 0, y: -6, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.97 }}
                  transition={{ duration: 0.15 }}
                  className="absolute right-0 top-full mt-1 z-40 w-44 rounded-2xl bg-white dark:bg-zinc-900 border border-[#ECE5D3] dark:border-zinc-800 shadow-xl p-1.5"
                >
                  {SORT_OPTIONS.map((o) => (
                    <li key={o.id}>
                      <button
                        role="option"
                        aria-selected={sortBy === o.id}
                        onClick={() => { setSortBy(o.id); setSortOpen(false) }}
                        className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-[13px] ${sortBy === o.id ? 'bg-[#F6EDCF] text-[#5E4710] font-bold' : 'text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-zinc-800'}`}
                      >
                        {o.label}
                        {sortBy === o.id && <Check className="w-4 h-4" />}
                      </button>
                    </li>
                  ))}
                </motion.ul>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Loader */}
        <AnimatePresence>
          {loading && (
            <motion.div
               initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
               className="flex justify-center"
            >
              <PremiumLoader />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Restaurant results */}
        {!loading && searchMode === "restaurants" && restaurantList.length > 0 && (
          <motion.div
            initial="hidden" animate="show"
            variants={{ hidden: { opacity: 0 }, show: { opacity: 1, transition: { staggerChildren: 0.07 } } }}
            className="space-y-4"
          >
            {restaurantList.map((r) => (
              <motion.div variants={{ hidden: { opacity: 0, y: 16 }, show: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 260, damping: 24 } } }} key={r._id}>
                <Link
                  to={`/user/restaurants/${r.slug || r.originalRestaurantId || r._id}`}
                  className="flex gap-4 p-3 bg-white dark:bg-zinc-900 rounded-[24px] border border-[#ECE5D3] dark:border-zinc-800 shadow-sm hover:shadow-[0_18px_34px_-22px_rgba(140,105,20,0.6)] hover:-translate-y-0.5 transition-all duration-300 active:scale-[0.98] group"
                >
                  <div className="relative w-[38%] max-w-[170px] aspect-[1/0.92] rounded-[18px] overflow-hidden bg-gray-100 dark:bg-zinc-800 shrink-0">
                    <div className="absolute inset-0 bg-gray-200 dark:bg-zinc-700 animate-pulse" />
                    <OptimizedImage
                      src={getMediaUrl(r.profileImage || r.image || (Array.isArray(r.images) && r.images[0]) || (Array.isArray(r.coverImages) && r.coverImages[0]))}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                      placeholderType="shop"
                      fallback="/placeholder-restaurant.jpg"
                    />
                    {r.offer && (
                      <div className="absolute top-2 left-0 bg-[#0B0B0B] text-[#F3D27A] text-[9px] font-black px-2.5 py-1 rounded-r-xl flex items-center gap-1 uppercase">
                        <BadgePercent className="w-3 h-3" />
                        {r.offer}
                      </div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0 py-1 flex flex-col">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-[17px] font-black text-gray-900 dark:text-white leading-snug line-clamp-2 group-hover:text-[#8C6914] transition-colors">{r.restaurantName}</h3>
                      {r.pureVegRestaurant && (
                        <span className="shrink-0 flex items-center gap-1 px-2 py-0.5 rounded-full bg-green-50 text-green-700 text-[11px] font-bold">
                          <span className="w-1.5 h-1.5 rounded-full bg-green-600" />Pure Veg
                        </span>
                      )}
                    </div>
                    {areaOf(r) && <p className="text-[13px] text-gray-500 dark:text-gray-400 mt-1 truncate">{areaOf(r)}</p>}
                    {Array.isArray(r.cuisines) && r.cuisines.length > 0 && (
                      <p className="text-[13px] text-gray-500 dark:text-gray-400 mt-0.5 line-clamp-1">{r.cuisines.join(" • ")}</p>
                    )}
                    {searchMode === "restaurants" && r.matchType === "food" && r.matchedDish && (
                      <p className="text-[12px] text-[#8C6914] mt-0.5 line-clamp-1">Serves {r.matchedDish}</p>
                    )}
                    <div className="mt-auto pt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-gray-700 dark:text-gray-300 font-semibold [&>span]:whitespace-nowrap">
                      <span className="flex items-center gap-1"><Clock className="w-3.5 h-3.5 text-[#8C6914]" />{r.estimatedDeliveryTime || "30 mins"}</span>
                      {Number(r.rating) > 0 && (
                        <span className="flex items-center gap-1"><Star className="w-3.5 h-3.5 text-[#B8902A] fill-[#B8902A]" />{Number(r.rating).toFixed(1)}</span>
                      )}
                      {Number.isFinite(distanceOf(r)) && (
                        <span className="flex items-center gap-1 text-gray-500"><MapPin className="w-3.5 h-3.5" />{distanceOf(r).toFixed(1)} km</span>
                      )}
                      {!getRestaurantAvailabilityStatus(r).isOpen && <span className="shrink-0 rounded-full bg-gray-400 px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-white">Offline</span>}
                    </div>
                  </div>
                </Link>
              </motion.div>
            ))}
          </motion.div>
        )}

        {/* Item results */}
        {!loading && searchMode === "items" && dishList.length > 0 && (
          <motion.div
            initial="hidden" animate="show"
            variants={{ hidden: { opacity: 0 }, show: { opacity: 1, transition: { staggerChildren: 0.07 } } }}
            className="space-y-4"
          >
            {dishList.map((r) => (
              <motion.button variants={{ hidden: { opacity: 0, y: 15 }, show: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 300, damping: 24 } } }} onClick={() => setSelectedDish(r)} key={r._id} className="flex w-full text-left gap-4 p-3 bg-white dark:bg-zinc-900 rounded-[24px] border border-[#ECE5D3] dark:border-zinc-800 shadow-sm hover:shadow-[0_18px_34px_-22px_rgba(140,105,20,0.6)] transition-all group overflow-hidden active:scale-[0.98]">
                <div className="w-24 h-24 rounded-2xl overflow-hidden bg-gray-100 dark:bg-zinc-800 flex-shrink-0 relative">
                  <div className="absolute inset-0 bg-gray-200 dark:bg-zinc-700 animate-pulse" />
                  <OptimizedImage
                    src={getMediaUrl(r.matchedDishImage || r.profileImage || r.image || (Array.isArray(r.images) && r.images[0]))}
                    className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                    fallback="/placeholder-dish.jpg"
                  />
                  {r.pureVegRestaurant && (
                    <div className="absolute top-1.5 left-1.5 w-4 h-4 border border-green-600 p-[1.5px] bg-white rounded-sm shadow-sm">
                      <div className="w-full h-full bg-green-600 rounded-full" />
                    </div>
                  )}
                </div>
                <div className="flex-1 min-w-0 py-1 flex flex-col justify-between">
                  <div>
                    <div className="mb-1 flex items-center gap-1.5">
                      <div className="text-[#8C6914] text-[9px] font-black uppercase tracking-wider px-2 py-0.5 bg-[#F6EDCF] rounded-full w-fit">
                        {r.restaurantName}
                      </div>
                      {!getRestaurantAvailabilityStatus(r).isOpen && <span className="shrink-0 rounded-full bg-gray-400 px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-white">Offline</span>}
                    </div>
                    <h3 className="text-base font-black text-gray-900 dark:text-white line-clamp-1 group-hover:text-[#8C6914] transition-colors">{r.matchedDish || query}</h3>
                  </div>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-[11px] text-gray-500 dark:text-zinc-400 mt-2 font-medium">
                      <div className="flex items-center gap-1">
                        <Star className="w-3 h-3 text-[#B8902A] fill-[#B8902A]" />
                        <span className="font-black text-gray-900 dark:text-white">{r.rating || "New"}</span>
                      </div>
                      <span className="text-gray-200">•</span>
                      <div className="flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        <span>{r.estimatedDeliveryTime || "30-40 mins"}</span>
                      </div>
                    </div>
                    {(r.matchedDishPrice || r.price) && (
                      <span className="text-sm font-black text-gray-900 dark:text-white bg-[#FBF7EB] dark:bg-zinc-800 px-2 py-1 rounded-lg">₹{Number(r.matchedDishPrice || r.price).toFixed(2)}</span>
                    )}
                  </div>
                </div>
              </motion.button>
            ))}
          </motion.div>
        )}

        {/* Items tab before typing */}
        {!loading && searchMode === "items" && !query && !selectedCategoryId && dishList.length === 0 && (
          <div className="flex flex-col items-center justify-center py-14 text-center">
            <div className="w-16 h-16 bg-[#F6EDCF] rounded-full flex items-center justify-center mb-3">
              <Utensils className="w-7 h-7 text-[#8C6914]" />
            </div>
            <h2 className="text-lg font-bold text-gray-900 dark:text-white mb-1">Search for a dish</h2>
            <p className="text-gray-500 text-sm max-w-xs">Type a dish name like biryani, paneer or thali, or pick a category above.</p>
          </div>
        )}

        {/* Empty state */}
        {!loading && (query || selectedCategoryId) &&
          ((searchMode === "restaurants" && restaurantList.length === 0) || (searchMode === "items" && dishList.length === 0)) && (
          <div className="flex flex-col items-center justify-center py-16 text-center">
             <div className="w-20 h-20 bg-[#F6EDCF] dark:bg-zinc-900 rounded-full flex items-center justify-center mb-4">
                <Search className="w-8 h-8 text-[#8C6914]" />
             </div>
             <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-2">We couldn't find any results</h2>
             <p className="text-slate-500 text-sm max-w-xs">Maybe try searching for something else or check your spelling</p>
             <Button variant="outline" onClick={handleClear} className="mt-6 rounded-xl border-[#B8902A] text-[#8C6914] hover:bg-[#FBF7EB]">
                Clear all filters
             </Button>
          </div>
        )}
      </div>
      {typeof window !== "undefined" && createPortal(
        <>
        <AnimatePresence>
          {selectedDish && (
            <>
              <motion.div 
                className="fixed inset-0 bg-black/60 z-[9999] backdrop-blur-sm"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setSelectedDish(null)}
              />
              <motion.div 
                className="fixed bottom-0 left-0 right-0 sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2 z-[10000] w-full sm:max-w-md bg-white dark:bg-zinc-900 rounded-t-[32px] sm:rounded-[32px] overflow-hidden shadow-2xl flex flex-col max-h-[90vh]"
                initial={{ y: "100%", opacity: 0.5 }}
                animate={{ opacity: 1, x: window.innerWidth >= 640 ? "-50%" : 0, y: window.innerWidth >= 640 ? "-50%" : 0 }}
                exit={{ y: "100%", opacity: 0 }}
                transition={{ type: "spring", damping: 25, stiffness: 300 }}
              >
                 <button onClick={() => setSelectedDish(null)} className="absolute top-4 right-4 z-10 w-8 h-8 flex items-center justify-center bg-black/40 backdrop-blur-md text-white rounded-full hover:bg-black/60 transition-colors">
                    <X className="w-5 h-5" />
                 </button>
                 
                 <div className="w-full h-56 sm:h-64 bg-gray-100 relative shrink-0">
                     <OptimizedImage 
                       src={getMediaUrl(selectedDish.matchedDishImage || selectedDish.profileImage || selectedDish.image || (Array.isArray(selectedDish.images) && selectedDish.images[0]))} 
                       className="w-full h-full object-cover" 
                       fallback="/placeholder-dish.jpg"
                     />
                     <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
                     <div className="absolute bottom-4 left-4 right-4 text-white">
                        <div className="flex items-center gap-2 mb-1">
                          {selectedDish.pureVegRestaurant && (
                            <div className="w-4 h-4 border border-green-500 p-[1.5px] bg-white rounded-sm shadow-sm flex items-center justify-center">
                               <div className="w-full h-full bg-green-500 rounded-full" />
                            </div>
                          )}
                          <div className="text-[10px] font-black uppercase tracking-wider bg-primary text-white px-2 py-0.5 rounded-full w-fit">
                             {selectedDish.restaurantName}
                          </div>
                        </div>
                        <h2 className="text-2xl font-black line-clamp-2 leading-tight">{selectedDish.matchedDish || selectedDish.name}</h2>
                     </div>
                 </div>
                 
                 <div className="p-5 overflow-y-auto">
                     <div className="flex items-center gap-4 text-[12px] text-gray-500 dark:text-zinc-400 font-bold uppercase tracking-tight mb-4">
                        <div className="flex items-center gap-1.5 bg-gray-100 dark:bg-zinc-800 px-2.5 py-1 rounded-lg text-gray-700 dark:text-gray-300">
                           <Star className="w-3.5 h-3.5 text-yellow-500 fill-yellow-500" />
                           {selectedDish.rating || "New"}
                        </div>
                        <div className="flex items-center gap-1.5 bg-gray-100 dark:bg-zinc-800 px-2.5 py-1 rounded-lg text-gray-700 dark:text-gray-300">
                           <Clock className="w-3.5 h-3.5" />
                           {selectedDish.estimatedDeliveryTime || "30 mins"}
                        </div>
                     </div>
                     
                     {(selectedDish.matchedDishDescription || selectedDish.description) && (
                       <p className="text-gray-600 dark:text-gray-400 text-sm mb-6 leading-relaxed bg-gray-50 dark:bg-zinc-800/50 p-4 rounded-2xl">
                         {selectedDish.matchedDishDescription || selectedDish.description}
                       </p>
                     )}
                 </div>
                 
                 <div className="p-4 bg-white dark:bg-zinc-900 border-t border-gray-100 dark:border-zinc-800 flex items-center justify-between shrink-0">
                    <div className="flex flex-col">
                      <span className="text-xs text-gray-500 dark:text-gray-400 font-bold uppercase tracking-wider">Price</span>
                      <span className="text-2xl font-black text-gray-900 dark:text-white">
                         {selectedDish.matchedDishPrice ? `₹${Number(selectedDish.matchedDishPrice).toFixed(2)}` : (selectedDish.price ? `₹${Number(selectedDish.price).toFixed(2)}` : '₹-')}
                      </span>
                    </div>
                    <Link 
                      to={`/user/restaurants/${selectedDish.slug || selectedDish.originalRestaurantId || selectedDish._id}${selectedDish.matchedDishId ? `?dish=${selectedDish.matchedDishId}` : ''}`} 
                      className="px-8 py-3.5 bg-primary text-white font-black uppercase tracking-wider text-sm rounded-2xl shadow-xl shadow-primary/30 hover:scale-105 active:scale-95 transition-all"
                    >
                       View & Add
                    </Link>
                 </div>
              </motion.div>
            </>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {isListening && (
            <motion.div 
              className="fixed inset-0 z-[10000] bg-[#050505] flex flex-col items-center justify-center"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              {/* Back Button */}
              <button 
                onClick={stopListening}
                className="absolute top-6 left-6 p-3 rounded-full bg-white/5 text-white/50 hover:bg-white/10 hover:text-white transition-colors"
              >
                <ArrowLeft className="w-6 h-6" />
              </button>

              {/* Central Animation Area */}
              <div className="relative flex items-center justify-center w-full max-w-[280px] aspect-square mb-12 mt-10">
                
                {/* Thin dashed outer circle */}
                <motion.div 
                  animate={{ rotate: 360 }}
                  transition={{ duration: 20, repeat: Infinity, ease: "linear" }}
                  className="absolute inset-0 rounded-full border border-red-600/30 border-dashed"
                />
                
                {/* Solid inner circle */}
                <motion.div 
                  animate={{ scale: [1, 1.05, 1] }}
                  transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
                  className="absolute inset-8 rounded-full border-[1px] border-red-600/80"
                />

                {/* Soundwaves - Left (Butterfly Wing) */}
                <div className="absolute left-[-40px] flex items-center justify-end gap-1.5 h-24 w-20 opacity-90">
                  {[6, 12, 20, 32, 48, 36, 24, 14, 8].map((h, i) => (
                    <motion.div 
                      key={`l-${i}`}
                      animate={{ height: [h, h*1.5, h] }}
                      transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.1 }}
                      className="w-1.5 bg-red-600 rounded-full shadow-[0_0_8px_rgba(220,38,38,0.6)]"
                    />
                  ))}
                </div>

                {/* Soundwaves - Right (Butterfly Wing) */}
                <div className="absolute right-[-40px] flex items-center justify-start gap-1.5 h-24 w-20 opacity-90">
                  {[6, 12, 20, 32, 48, 36, 24, 14, 8].map((h, i) => (
                    <motion.div 
                      key={`r-${i}`}
                      animate={{ height: [h, h*1.5, h] }}
                      transition={{ duration: 1.2, repeat: Infinity, delay: (8-i) * 0.1 }}
                      className="w-1.5 bg-red-600 rounded-full shadow-[0_0_8px_rgba(220,38,38,0.6)]"
                    />
                  ))}
                </div>

                {/* Center Button */}
                <div className="relative z-10 w-36 h-36 rounded-full bg-gradient-to-b from-[#2a2a2a] to-[#0a0a0a] border-[4px] border-[#111] shadow-[0_0_0_2px_rgba(220,38,38,0.8),0_0_60px_rgba(220,38,38,0.3)] flex items-center justify-center">
                  <motion.div
                    animate={{ scale: [1, 1.15, 1] }}
                    transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }}
                  >
                    <Mic className="w-14 h-14 text-red-500 fill-red-500" strokeWidth={1} />
                  </motion.div>
                </div>
              </div>

              {/* Text */}
              <div className="text-center space-y-4 px-6 mt-4">
                <motion.h2 
                  animate={{ opacity: [0.5, 1, 0.5] }}
                  transition={{ duration: 2, repeat: Infinity }}
                  className="text-[22px] font-bold text-red-500 tracking-wide"
                >
                  Listening...
                </motion.h2>
                <p className="text-gray-400 text-[15px] font-medium leading-relaxed max-w-[200px] mx-auto">
                  How can we help<br/>you with your order?
                </p>
              </div>

              {/* Loading Dots */}
              <div className="flex gap-3 mt-10">
                {[0, 1, 2].map((i) => (
                  <motion.div
                    key={i}
                    animate={{ opacity: [0.3, 1, 0.3], scale: [0.8, 1, 0.8] }}
                    transition={{ duration: 1.5, repeat: Infinity, delay: i * 0.2 }}
                    className={`rounded-full ${i === 1 ? 'bg-red-500 w-2.5 h-2.5' : 'bg-[#441111] w-2 h-2 mt-[1px]'}`}
                  />
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </>,
      document.body
    )}
  </div>
)
}
