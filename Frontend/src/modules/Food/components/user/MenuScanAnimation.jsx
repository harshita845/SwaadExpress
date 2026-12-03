import { useEffect, useState } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { RestaurantDetailSkeleton } from "@food/components/ui/loading-skeletons"

const FADE_MS = 250

// Loading overlay for menu pages. It goes away as soon as the page reports `ready`
// (data loaded), and `duration` is only an upper limit so it never blocks for long.
export default function MenuScanAnimation({ onComplete, duration = 3000, ready = false }) {
  const [visible, setVisible] = useState(true)

  useEffect(() => {
    const hideAfter = ready ? 0 : Math.max(0, duration - FADE_MS)
    const hideTimer = setTimeout(() => setVisible(false), hideAfter)
    const doneTimer = setTimeout(() => onComplete?.(), hideAfter + FADE_MS)

    return () => {
      clearTimeout(hideTimer)
      clearTimeout(doneTimer)
    }
  }, [duration, onComplete, ready])

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 1 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: FADE_MS / 1000 }}
          className="fixed inset-0 z-[9999] bg-white overflow-hidden"
        >
          <RestaurantDetailSkeleton />
        </motion.div>
      )}
    </AnimatePresence>
  )
}
