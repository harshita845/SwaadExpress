import React, { useState, useEffect } from 'react'
import { useLocation } from 'react-router-dom'

/**
 * Lightweight route-change loader (CSS only).
 * Avoids framer-motion AnimatePresence — it can throw removeChild errors
 * inside device simulators / StrictMode when the overlay unmounts quickly.
 */
export default function PageLoader() {
  const [isNavigating, setIsNavigating] = useState(false)
  const location = useLocation()

  useEffect(() => {
    if (
      location.pathname.includes('/under-250') ||
      location.pathname.includes('/restaurants/') ||
      location.pathname.includes('/terms') ||
      location.pathname.includes('/privacy') ||
      location.pathname.includes('/support')
    ) {
      setIsNavigating(false)
      return undefined
    }

    setIsNavigating(true)
    const timer = setTimeout(() => setIsNavigating(false), 500)
    return () => clearTimeout(timer)
  }, [location.pathname])

  if (!isNavigating) return null

  return (
    <div
      className="fixed inset-0 z-[999999] bg-white/40 dark:bg-black/40 backdrop-blur-[1px] flex items-center justify-center animate-in fade-in duration-200"
      role="status"
      aria-live="polite"
      aria-label="Loading page"
    >
      <div className="relative flex h-16 w-16 items-center justify-center rounded-full bg-[#0B0B0B] shadow-[0_12px_32px_-12px_rgba(140,105,20,0.6)]">
        <div className="absolute inset-0 rounded-full border-2 border-[#D4AF37]/20" />
        <div className="absolute inset-0 animate-spin rounded-full border-2 border-transparent border-t-[#D4AF37]" />
        <img src="/logo.png" alt="" className="h-12 w-12 rounded-full" />
      </div>
    </div>
  )
}
