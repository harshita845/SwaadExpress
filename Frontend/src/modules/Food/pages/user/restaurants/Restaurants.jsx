import { useEffect, useMemo, useState } from "react"
import { Link } from "react-router-dom"
import { ArrowLeft, Clock, MapPin, Heart, Star } from "lucide-react"
import AnimatedPage from "@food/components/user/AnimatedPage"
import Footer from "@food/components/user/Footer"
import ScrollReveal from "@food/components/user/ScrollReveal"
import TextReveal from "@food/components/user/TextReveal"
import { Card, CardTitle, CardContent } from "@food/components/ui/card"
import { Button } from "@food/components/ui/button"
import { RestaurantGridSkeleton } from "@food/components/ui/loading-skeletons"
import { useProfile } from "@food/context/ProfileContext"
import { useAppLocation } from "@food/hooks/useAppLocation"
import { restaurantAPI } from "@food/api"
import { API_BASE_URL } from "@food/api/config"
import { useDelayedLoading } from "@food/hooks/useDelayedLoading"
import { getPlaceholderImage } from "@/shared/utils/media.js"
import { calculateDistance } from "@food/utils/common"
import { getRestaurantAvailabilityStatus } from "@food/utils/restaurantAvailability"
import { useAppLogo } from "@food/hooks/useAppLogo"
import useAppBackNavigation from "@food/hooks/useAppBackNavigation"

const BACKEND_ORIGIN = API_BASE_URL.replace(/\/api(\/v\d+)?\/?$/, "")

const normalizeImageUrl = (imageUrl) => {
  if (typeof imageUrl !== "string" || !imageUrl.trim()) return ""
  const trimmed = imageUrl.trim()
  if (/^(https?:)?\/\//i.test(trimmed) || /^data:/i.test(trimmed) || /^blob:/i.test(trimmed)) {
    return trimmed
  }
  return trimmed.startsWith("/")
    ? `${BACKEND_ORIGIN}${trimmed}`
    : `${BACKEND_ORIGIN}/${trimmed}`
}

const pickRestaurantImage = (restaurant) => {
  const candidates = [
    restaurant?.coverImage?.url,
    restaurant?.coverImage,
    ...(Array.isArray(restaurant?.coverImages) ? restaurant.coverImages.map((img) => img?.url || img) : []),
    ...(Array.isArray(restaurant?.menuImages) ? restaurant.menuImages.map((img) => img?.url || img) : []),
    restaurant?.profileImage?.url,
    restaurant?.profileImage,
  ]
  const firstValid = candidates.find((value) => typeof value === "string" && value.trim())
  return normalizeImageUrl(firstValid || "")
}

export default function Restaurants() {
  const goBack = useAppBackNavigation()
  const { addFavorite, removeFavorite, isFavorite } = useProfile()
  const { location: userLocation, zoneId } = useAppLocation()
  const logoUrl = useAppLogo('user_app') || "/logo.png"
  const [restaurants, setRestaurants] = useState([])
  const [loading, setLoading] = useState(true)
  const showRestaurantsSkeleton = useDelayedLoading(loading)

  useEffect(() => {
    let cancelled = false

    const fetchRestaurants = async () => {
      try {
        setLoading(true)
        const params = { limit: 300, _ts: Date.now() }
        if (zoneId) {
          params.zoneId = zoneId
        }
        const response = await restaurantAPI.getRestaurants(params)
        const list =
          response?.data?.data?.restaurants ||
          response?.data?.restaurants ||
          []
        if (cancelled) return

        const transformed = list.map((restaurant) => {
          const slug =
            restaurant?.slug ||
            String(restaurant?.name || "")
              .toLowerCase()
              .trim()
              .replace(/\s+/g, "-")
          const cuisine = Array.isArray(restaurant?.cuisines) && restaurant.cuisines.length > 0
            ? restaurant.cuisines[0]
            : "Multi-cuisine"
          const cuisinesText = Array.isArray(restaurant?.cuisines) && restaurant.cuisines.length > 0
            ? restaurant.cuisines.slice(0, 3).join(" • ")
            : cuisine
          // Real distance only: server value, else computed from the user's location, else hidden
          const coords = restaurant?.location?.coordinates
          let distance = ""
          if (typeof restaurant?.distance === "number") distance = `${restaurant.distance.toFixed(1)} km`
          else if (restaurant?.distanceText) distance = restaurant.distanceText
          else if (Array.isArray(coords) && coords.length === 2 && userLocation?.latitude && userLocation?.longitude) {
            const km = calculateDistance(userLocation.latitude, userLocation.longitude, coords[1], coords[0])
            if (Number.isFinite(km)) distance = `${km.toFixed(1)} km`
          }
          const isBanned = Boolean(
            restaurant?.isBanned === true || 
            restaurant?.status === 'banned' || 
            (restaurant?.status === 'rejected' && /disabled by admin|banned/i.test(restaurant?.rejectionReason || ''))
          );
          return {
            id: restaurant?._id || restaurant?.restaurantId || slug,
            isBanned,
            isOffline: isBanned || !getRestaurantAvailabilityStatus(restaurant).isOpen,
            slug,
            name: restaurant?.name || "Unknown Restaurant",
            cuisine,
            rating: Number(restaurant?.rating || 0) || 4.5,
            deliveryTime: restaurant?.estimatedDeliveryTime || (restaurant?.estimatedDeliveryTimeMinutes ? `${restaurant.estimatedDeliveryTimeMinutes} mins` : "25-30 mins"),
            distance,
            cuisinesText,
            area: restaurant?.location?.area || restaurant?.area || restaurant?.city || "",
            pureVeg: Boolean(restaurant?.pureVegRestaurant),
            priceRange: restaurant?.priceRange || "$$",
            image: pickRestaurantImage(restaurant),
          }
        })

        transformed.sort((a, b) => {
          return Number(a.isOffline) - Number(b.isOffline);
        });
        setRestaurants(transformed)
      } catch (error) {
        if (!cancelled) {
          setRestaurants([])
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    fetchRestaurants()
    return () => {
      cancelled = true
    }
  }, [zoneId, userLocation?.latitude, userLocation?.longitude])

  const hasRestaurants = useMemo(() => restaurants.length > 0, [restaurants.length])

  return (
    <AnimatedPage className="min-h-screen bg-[#FAF8F3] dark:bg-[#0a0a0a]">
      <div className="max-w-7xl mx-auto px-3 sm:px-4 md:px-6 lg:px-8 xl:px-12 py-4 sm:py-6 md:py-8 lg:py-10 space-y-4 sm:space-y-6 lg:space-y-8">
        <ScrollReveal>
          <div className="flex items-center gap-3 sm:gap-4 lg:gap-5 mb-4 lg:mb-6">
            <Button variant="ghost" size="icon" onClick={goBack} aria-label="Back" className="rounded-full h-11 w-11 bg-[#F6EDCF] hover:bg-[#EEDBA0] dark:bg-gray-800">
              <ArrowLeft className="h-5 w-5 text-[#8C6914] dark:text-gray-100" />
            </Button>
            <TextReveal className="flex items-center gap-2 sm:gap-3 lg:gap-4">
              <div>
                <h1 className="text-lg sm:text-xl md:text-2xl lg:text-3xl xl:text-4xl font-bold text-gray-900 dark:text-white">
                  All Restaurants
                </h1>
                {hasRestaurants && (
                  <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-0.5">{restaurants.length} restaurants delivering to you</p>
                )}
              </div>
            </TextReveal>
          </div>
        </ScrollReveal>

        {showRestaurantsSkeleton ? (
          <RestaurantGridSkeleton count={4} />
        ) : !hasRestaurants ? (
          <div className="py-16 text-center text-sm text-gray-500">No restaurants available right now.</div>
        ) : (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 lg:gap-5 xl:gap-6 pt-1">
              {restaurants.map((restaurant, index) => {
                const favorite = !restaurant.isBanned && isFavorite(restaurant.slug)

                const handleToggleFavorite = (e) => {
                  e.preventDefault()
                  e.stopPropagation()
                  if (restaurant.isBanned) return
                  if (favorite) {
                    removeFavorite(restaurant.slug)
                  } else {
                    addFavorite({
                      slug: restaurant.slug,
                      name: restaurant.name,
                      cuisine: restaurant.cuisine,
                      rating: restaurant.rating,
                      deliveryTime: restaurant.deliveryTime,
                      distance: restaurant.distance,
                      priceRange: restaurant.priceRange,
                      image: restaurant.image,
                    })
                  }
                }

                const CardWrapper = restaurant.isBanned ? "div" : Link
                const cardWrapperProps = restaurant.isBanned
                  ? { className: "h-full flex cursor-not-allowed select-none" }
                  : { to: `/restaurants/${restaurant.slug}`, className: "h-full flex" }

                return (
                  <ScrollReveal key={restaurant.id} delay={index * 0.05}>
                    <CardWrapper {...cardWrapperProps}>
                      <Card className={`w-full overflow-hidden rounded-[24px] border border-[#ECE5D3] dark:border-gray-800 bg-white dark:bg-[#1a1a1a] p-3 transition-all duration-300 group ${
                        restaurant.isOffline
                          ? `grayscale opacity-75 ${restaurant.isBanned ? "cursor-not-allowed select-none" : "cursor-pointer"}`
                          : "cursor-pointer hover:-translate-y-0.5 hover:shadow-[0_18px_34px_-22px_rgba(140,105,20,0.6)] active:scale-[0.99]"
                      }`}>
                        <div className="flex gap-3.5 md:flex-col">
                          <div className="relative w-[38%] max-w-[170px] aspect-[1/0.95] md:w-full md:max-w-none md:aspect-[16/10] flex-shrink-0 rounded-[18px] overflow-hidden bg-gray-100 dark:bg-gray-800">
                            <img
                              src={restaurant.image || getPlaceholderImage({ width: 400, height: 300, text: "Restaurant" })}
                              alt={restaurant.name}
                              loading={index < 4 ? "eager" : "lazy"}
                              className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                            />
                            <div className="absolute bottom-2 left-2 flex items-center gap-1 rounded-lg bg-white/95 dark:bg-black/70 px-1.5 py-0.5 shadow-sm">
                              <Star className="h-3 w-3 fill-[#B8902A] text-[#B8902A]" />
                              <span className="text-[11px] font-bold text-gray-900 dark:text-white">{restaurant.rating.toFixed(1)}</span>
                            </div>
                            {!restaurant.isBanned && (
                              <button
                                type="button"
                                aria-label={favorite ? "Remove from favourites" : "Save to favourites"}
                                onClick={handleToggleFavorite}
                                className="absolute top-2 right-2 h-8 w-8 rounded-full bg-white/95 dark:bg-black/60 flex items-center justify-center shadow-sm active:scale-90 transition-transform"
                              >
                                <Heart className={`h-4 w-4 ${favorite ? "fill-red-500 text-red-500" : "text-gray-700 dark:text-gray-200"}`} />
                              </button>
                            )}
                          </div>

                          <CardContent className="flex-1 min-w-0 p-0 py-1 flex flex-col">
                            <div className="flex items-start justify-between gap-2">
                              <CardTitle className="text-[16px] sm:text-lg leading-snug line-clamp-2 text-gray-900 dark:text-white group-hover:text-[#8C6914] transition-colors">
                                {restaurant.name}
                              </CardTitle>
                              {restaurant.pureVeg && (
                                <span className="shrink-0 flex items-center gap-1 px-2 py-0.5 rounded-full bg-green-50 text-green-700 text-[10px] font-bold">
                                  <span className="w-1.5 h-1.5 rounded-full bg-green-600" />Pure Veg
                                </span>
                              )}
                            </div>
                            {restaurant.area && (
                              <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-1 line-clamp-1">{restaurant.area}</p>
                            )}
                            <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-0.5 line-clamp-1">{restaurant.cuisinesText}</p>

                            <div className="mt-auto pt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-[13px] text-gray-700 dark:text-gray-300 font-semibold">
                              <span className="flex items-center gap-1 whitespace-nowrap"><Clock className="h-3.5 w-3.5 text-[#8C6914]" />{restaurant.deliveryTime}</span>
                              {restaurant.distance && (
                                <span className="flex items-center gap-1 whitespace-nowrap text-gray-500"><MapPin className="h-3.5 w-3.5" />{restaurant.distance}</span>
                              )}
                            </div>
                            <div className="pt-2.5">
                              {restaurant.isOffline ? (
                                <span className="inline-block bg-gray-400 text-white text-xs font-semibold px-3 py-1 rounded-md">
                                  Offline
                                </span>
                              ) : (
                                <span className="inline-flex items-center justify-center h-8 px-4 rounded-full bg-[#F6EDCF] text-[#8C6914] text-xs font-bold group-hover:bg-[#8C6914] group-hover:text-white transition-colors">
                                  Order Now
                                </span>
                              )}
                            </div>
                          </CardContent>
                        </div>
                      </Card>
                    </CardWrapper>
                  </ScrollReveal>
                )
              })}
            </div>

            {/* End of list SwaadExpress branding */}
            <div className="pt-10 pb-6 flex flex-col items-center justify-center select-none">
              <div className="flex items-center gap-4 w-full max-w-xs sm:max-w-sm">
                <div className="h-px flex-1 bg-gradient-to-r from-transparent via-gray-200 dark:via-zinc-800 to-gray-300 dark:to-zinc-700" />
                <div className="flex items-center justify-center">
                  <div className="h-14 w-14 sm:h-16 sm:w-16 rounded-full bg-white dark:bg-zinc-900 border border-gray-200/90 dark:border-zinc-800 shadow-sm flex items-center justify-center p-2.5 overflow-hidden ring-4 ring-gray-100 dark:ring-zinc-800/60 transition-transform duration-300 hover:scale-105">
                    <img
                      src={logoUrl}
                      alt="SwaadExpress"
                      className="h-full w-full object-contain"
                      onError={(e) => {
                        e.currentTarget.src = "/logo.png";
                      }}
                    />
                  </div>
                </div>
                <div className="h-px flex-1 bg-gradient-to-l from-transparent via-gray-200 dark:via-zinc-800 to-gray-300 dark:to-zinc-700" />
              </div>
              <p className="text-[11px] sm:text-xs font-semibold tracking-widest uppercase text-gray-400 dark:text-zinc-500 mt-3">
                That's all for now
              </p>
            </div>
          </div>
        )}
      </div>
      <Footer />
    </AnimatedPage>
  )
}
