import { useState, useEffect } from "react"
import { Link, useNavigate } from "react-router-dom"
import { ArrowLeft, Star, Clock, BadgePercent, Ticket, Sparkles } from "lucide-react"
import { Button } from "@food/components/ui/button"
import { Card, CardContent } from "@food/components/ui/card"
import { restaurantAPI } from "@food/api"
import useAppBackNavigation from "@food/hooks/useAppBackNavigation"
import { toast } from "sonner"
import { RestaurantGridSkeleton } from "@food/components/ui/loading-skeletons"
import { useDelayedLoading } from "@food/hooks/useDelayedLoading"

// Themed header photo (public/)
const OFFER_HERO = "/images/hero_bg.webp"
const debugLog = (...args) => {}
const debugWarn = (...args) => {}
const debugError = (...args) => {}


export default function Offers() {
  const navigate = useNavigate()
  const goBack = useAppBackNavigation()
  const [offers, setOffers] = useState([])
  const [groupedOffers, setGroupedOffers] = useState({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const showOffersSkeleton = useDelayedLoading(loading)

  // Fetch offers from API
  useEffect(() => {
    const fetchOffers = async () => {
      try {
        setLoading(true)
        setError(null)
        const response = await restaurantAPI.getPublicOffers()
        const data = response?.data?.data
        
        if (data) {
          setOffers(data.allOffers || [])
          setGroupedOffers(data.groupedByOffer || {})
        }
      } catch (err) {
        debugError('Error fetching offers:', err)
        debugError('Error details:', err?.response?.data || err?.message)
        const errorMessage = err?.response?.data?.message || err?.message || 'Failed to load offers'
        setError(errorMessage)
        toast.error(errorMessage)
      } finally {
        setLoading(false)
      }
    }

    fetchOffers()
  }, [])

  return (
    <div className="min-h-screen bg-[#FAF8F3] dark:bg-[#0a0a0a]">
      {/* Header: food photo + warm gold glow */}
      <div className="relative w-full overflow-hidden h-[230px] md:h-[300px] rounded-b-[32px]">
        <img src={OFFER_HERO} alt="" className="absolute inset-0 w-full h-full object-cover scale-105" />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(23,19,11,0.55)_0%,rgba(23,19,11,0.15)_45%,rgba(140,105,20,0.75)_100%)]" />
        <button
          onClick={goBack}
          aria-label="Back"
          className="absolute top-4 left-4 md:top-6 md:left-6 z-20 w-11 h-11 md:w-12 md:h-12 bg-white/90 backdrop-blur-sm rounded-full flex items-center justify-center shadow-md hover:bg-white active:scale-90 transition-all"
        >
          <ArrowLeft className="h-5 w-5 md:h-6 md:w-6 text-[#8C6914]" />
        </button>
        <div className="absolute inset-x-0 bottom-0 z-10 px-5 pb-6 md:px-10 md:pb-8">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F6EDCF] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#8C6914] shadow-sm">
            <Sparkles className="h-3.5 w-3.5" /> Swaad deals
          </span>
          <h1 className="mt-2 text-[30px] md:text-5xl font-extrabold leading-tight text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.45)]">
            Great Offers
          </h1>
          <p className="text-sm md:text-base font-medium text-white/90 drop-shadow">Save big on your next meal!</p>
        </div>
      </div>

      {/* Content */}
      <div className="px-4 sm:px-6 md:px-8 lg:px-10 py-6 md:py-8 lg:py-10 space-y-6 md:space-y-8">
        <div className="max-w-7xl mx-auto space-y-6 md:space-y-8">
        {/* Loading State */}
        {showOffersSkeleton && <RestaurantGridSkeleton count={4} compact />}

        {/* Error State */}
        {error && !loading && (
          <div className="flex flex-col items-center justify-center py-20">
            <p className="text-red-500 dark:text-red-400 text-center">{error}</p>
            <Button onClick={() => window.location.reload()} className="mt-4">Retry</Button>
          </div>
        )}

        {/* Offers Sections */}
        {!showOffersSkeleton && !error && (
          <>
            {/* Grouped Offers Sections */}
            {Object.keys(groupedOffers).length > 0 && Object.entries(groupedOffers).map(([offerText, dishes]) => (
              <section key={offerText}>
                <h2 className="flex items-center justify-center gap-2 text-xl sm:text-2xl font-black text-[#8C6914] dark:text-[#E6C35C] text-center mb-4 tracking-wide">
                  <BadgePercent className="h-6 w-6" />
                  {offerText}
                </h2>
                
                {/* Restaurant Cards - Grid Layout */}
                <div 
                  className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 md:gap-5 lg:gap-6"
                >
                  {dishes.slice(0, 8).map((dish) => (
                    <Link 
                      key={dish.id} 
                      to={`/user/restaurants/${dish.restaurantSlug}`}
                      className="w-full"
                    >
                      <div className="group">
                        {/* Image Container */}
                        <div className="relative h-32 sm:h-36 rounded-2xl overflow-hidden mb-2 shadow-sm ring-1 ring-[#ECE5D3]">
                          <img 
                            src={dish.dishImage || dish.restaurantImage || "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=400&h=300&fit=crop"} 
                            alt={dish.dishName}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                          {/* Offer Badge */}
                          <div className="absolute top-2 left-2 bg-[#F6EDCF] text-[#5E4710] text-[10px] sm:text-xs font-bold px-2 py-1 rounded-lg shadow-sm">
                            {dish.offer}
                          </div>
                        </div>
                        
                        {/* Rating Badge */}
                        <div className="flex items-center gap-1 mb-1">
                          <div className="bg-green-600 text-white text-xs font-bold px-1.5 py-0.5 rounded flex items-center gap-0.5">
                            {dish.restaurantRating?.toFixed(1) || '0.0'}
                            <Star className="h-2.5 w-2.5 fill-white" />
                          </div>
                        </div>
                        
                        {/* Restaurant Info */}
                        <h3 className="font-semibold text-gray-900 dark:text-gray-100 text-sm line-clamp-1">
                          {dish.restaurantName}
                        </h3>
                        <p className="text-xs text-gray-600 dark:text-gray-400 line-clamp-1 mb-1">
                          {dish.dishName} - ₹{dish.discountedPrice}
                        </p>
                        <div className="flex items-center gap-1 text-gray-500 dark:text-gray-400 text-xs">
                          <Clock className="h-3 w-3" />
                          <span>{dish.deliveryTime}</span>
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              </section>
            ))}

            {/* Coupon-style offers (admin created) */}
            {Object.keys(groupedOffers).length === 0 && offers.length > 0 && (
              <section className="space-y-4">
                <h2 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-gray-100">
                  Available Coupons
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {offers.map((o) => (
                    <Card key={o.id || o.offerId} className="relative overflow-hidden rounded-[20px] border border-dashed border-[#D4AF37] bg-white dark:bg-[#1a1a1a] shadow-[0_14px_30px_-22px_rgba(140,105,20,0.6)]">
                      <CardContent className="p-4 space-y-2">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-xs text-slate-500 dark:text-slate-400">Coupon</p>
                            <p className="text-lg font-extrabold text-[#8C6914] dark:text-[#E6C35C] tracking-[0.12em]">
                              {o.couponCode || "-"}
                            </p>
                          </div>
                          <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-[#F6EDCF] text-[#8C6914]">
                            {o.title || "Offer"}
                          </span>
                        </div>
                        <p className="text-sm text-slate-700 dark:text-slate-300">
                          <span className="font-semibold">Restaurant:</span>{" "}
                          {o.restaurantName || "All Restaurants"}
                        </p>
                        {o.endDate && (
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            Valid till: {new Date(o.endDate).toLocaleDateString()}
                          </p>
                        )}
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </section>
            )}

            {offers.length === 0 && !loading && (
              <div className="flex flex-col items-center text-center py-12 px-6">
                <div className="relative w-20 h-20 mb-4">
                  <span aria-hidden="true" style={{ "--pulse-to": 1.2 }} className="absolute inset-0 rounded-[24px] bg-[rgba(212,175,55,0.55)] animate-[sx-pulse_2.6s_ease-in-out_infinite]" />
                  <span className="relative flex h-20 w-20 items-center justify-center rounded-[24px] bg-[#F6EDCF] dark:bg-[#2A2418] shadow-[0_12px_26px_-16px_rgba(140,105,20,0.7)]">
                    <Ticket className="h-9 w-9 text-[#8C6914] dark:text-[#E6C35C]" />
                  </span>
                </div>
                <h2 className="text-lg font-bold text-gray-900 dark:text-white">No offers live right now</h2>
                <p className="text-sm text-gray-500 dark:text-gray-400 mt-1 max-w-xs">New deals from your favourite restaurants will show up here as soon as they go live.</p>
                <Link to="/user/restaurants" className="mt-5 inline-flex items-center justify-center h-11 px-6 rounded-full bg-[#8C6914] text-white text-sm font-bold shadow-[0_12px_24px_-12px_rgba(140,105,20,0.9)] hover:bg-[#7A5C12] active:scale-95 transition-all">
                  Browse restaurants
                </Link>
              </div>
            )}
          </>
        )}
        </div>
      </div>
    </div>
  )
}

