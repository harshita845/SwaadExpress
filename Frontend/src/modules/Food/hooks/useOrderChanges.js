import { useEffect, useState } from "react"
import { useRestaurantNotifications } from "@food/hooks/useRestaurantNotifications"

/**
 * For a restaurant page that shows orders and stays open: changes whenever it should load them again, quietly.
 * That is on any news about an order, and when the page or the connection is back, because news missed in between
 * isn't sent again. Same as useOrderChanges in the restaurant app.
 */
export default function useOrderChanges() {
  const { isConnected } = useRestaurantNotifications()
  const [changes, setChanges] = useState(0)
  useEffect(() => {
    const note = () => setChanges((n) => n + 1)
    const onVisible = () => {
      if (document.visibilityState === "visible") note()
    }
    window.addEventListener("restaurantOrderStatusUpdate", note)
    document.addEventListener("visibilitychange", onVisible)
    return () => {
      window.removeEventListener("restaurantOrderStatusUpdate", note)
      document.removeEventListener("visibilitychange", onVisible)
    }
  }, [])
  return `${changes}|${isConnected}`
}
