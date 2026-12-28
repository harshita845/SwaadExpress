import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Sparkles } from "lucide-react";
import { foodImages } from "@food/constants/images";
import SlideStrip from "@food/components/user/SlideStrip";

const RestaurantCarouselStateContext = createContext(null);

export function RestaurantCarouselStateProvider({ children }) {
  const [activeSlide, setActiveSlide] = useState(null);
  const value = useMemo(() => ({ activeSlide, setActiveSlide }), [activeSlide]);

  return (
    <RestaurantCarouselStateContext.Provider value={value}>
      {children}
    </RestaurantCarouselStateContext.Provider>
  );
}

function resolveSlideOffer(restaurant, slide) {
  if (!slide?.isRecommended) return null;

  const originalPrice = Number(slide.price) || 0;
  if (originalPrice <= 0) return null;

  const buildResult = (discountValue, isFlat, offerText) => {
    const value = Number(discountValue) || 0;
    if (value <= 0) return null;

    const discountedPrice = isFlat
      ? Math.max(0, originalPrice - value)
      : Math.max(0, originalPrice * (1 - value / 100));

    if (discountedPrice >= originalPrice) return null;
    return { offerText, originalPrice, discountedPrice };
  };

  const specificDiscount = Array.isArray(restaurant?.itemDiscounts)
    ? restaurant.itemDiscounts.find((discount) => String(discount.itemId) === String(slide.id))
    : null;
  if (specificDiscount && Number(specificDiscount.discountValue) > 0) {
    const value = Number(specificDiscount.discountValue);
    const isFlat = String(specificDiscount.discountType || "").toUpperCase() === "FLAT";
    return buildResult(value, isFlat, isFlat ? `FLAT ₹${value} OFF` : `${value}% OFF`);
  }

  if (Number(slide.discountPercent) > 0) {
    const value = Number(slide.discountPercent);
    return buildResult(value, false, `${value}% OFF`);
  }

  const matchingRule = (restaurant?.discountRules || []).find((rule) => {
    const conditionValue = Number(rule.conditionValue);
    return (
      (rule.conditionType === "PRICE_ABOVE" && originalPrice > conditionValue) ||
      (rule.conditionType === "PRICE_BELOW" && originalPrice < conditionValue)
    );
  });
  if (matchingRule && Number(matchingRule.discountValue) > 0) {
    const value = Number(matchingRule.discountValue);
    return buildResult(value, false, `${value}% OFF`);
  }

  if (Number(restaurant?.discount) > 0) {
    const value = Number(restaurant.discount);
    return buildResult(value, false, `${value}% OFF`);
  }
  return null;
}

export function resolveItemOffer(restaurant, item) {
  return resolveSlideOffer(restaurant, { ...item, isRecommended: true });
}

function OfferBannerContent({ item }) {
  if (!item) return null;
  return (
    <div className="flex items-center w-full gap-2 px-3 py-1.5">
      <span className="text-[12px] font-black text-black uppercase whitespace-nowrap">
        {item.offerText}
      </span>
      <div className="w-[3px] h-[3px] rounded-full bg-black/60 shrink-0" />
      <span className="font-bold text-black text-[11px] whitespace-nowrap truncate flex-1">
        {item.name}
      </span>
      <div className="flex items-center gap-1.5 shrink-0 pl-1">
        {Number.isFinite(item.discountedPrice) && item.discountedPrice < item.price ? (
          <>
            <span className="text-[10px] text-black/50 line-through">₹{Math.round(item.price)}</span>
            <span className="font-semibold text-black text-[11px]">₹{Math.round(item.discountedPrice)}</span>
          </>
        ) : (
          <span className="font-semibold text-black text-[11px]">₹{Math.round(item.price)}</span>
        )}
      </div>
    </div>
  );
}

function getBannerItems(restaurant) {
  const items = [];

  if (Array.isArray(restaurant?.itemDiscounts) && restaurant.itemDiscounts.some((d) => d.name)) {
    restaurant.itemDiscounts.forEach((d) => {
      if (d.name) {
        items.push({ id: d.itemId, name: d.name, price: d.price || 0 });
      }
    });
  }

  if (items.length === 0 && Array.isArray(restaurant?.menu?.sections)) {
    restaurant.menu.sections.forEach((section) => {
      if (Array.isArray(section.items)) items.push(...section.items);
    });
  }

  if (items.length === 0) {
    if (Array.isArray(restaurant?.popularItems) && restaurant.popularItems.length > 0) {
      items.push(...restaurant.popularItems);
    } else if (Array.isArray(restaurant?.menuItems) && restaurant.menuItems.length > 0) {
      items.push(...restaurant.menuItems);
    }
  }

  if (items.length === 0 && restaurant?.featuredDish) {
    items.push({
      name: restaurant.featuredDish,
      price: restaurant.featuredPrice || 0,
      originalPrice: restaurant.featuredPrice || 0,
    });
  }

  const globalOffers = Array.isArray(restaurant?.offers) ? restaurant.offers : [];
  const bestGlobalOffer = globalOffers.reduce(
    (best, offer) =>
      !best || Number(offer.discountValue) > Number(best.discountValue) ? offer : best,
    null,
  );

  return items
    .map((item) => {
      let priceNum = Number(item.price || item.originalPrice || 0);
      if (typeof item.price === "string") {
        const parsed = parseFloat(item.price.replace(/[^0-9.]/g, ""));
        if (!isNaN(parsed)) priceNum = parsed;
      }

      let discountedPrice = null;
      let dText = "SPECIAL OFFER";
      const specificDiscount = Array.isArray(restaurant?.itemDiscounts)
        ? restaurant.itemDiscounts.find(
            (discount) =>
              String(discount.itemId) === String(item.id || item._id || item.menuItemId),
          )
        : null;

      if (specificDiscount) {
        const discountValue = Number(specificDiscount.discountValue) || 0;
        const isFlat = String(specificDiscount.discountType || "").toUpperCase() === "FLAT";
        discountedPrice = isFlat
          ? Math.max(0, priceNum - discountValue)
          : priceNum * (1 - discountValue / 100);
        dText = isFlat ? `FLAT ₹${discountValue} OFF` : `${discountValue}% OFF`;
      } else if (bestGlobalOffer) {
        const discountValue = Number(bestGlobalOffer.discountValue) || 0;
        const isFlat = String(bestGlobalOffer.discountType || "").toUpperCase() === "FLAT";
        if (isFlat) {
          discountedPrice = Math.max(0, priceNum - discountValue);
        } else {
          const maxDiscount = Number(bestGlobalOffer.maxDiscount) || Infinity;
          discountedPrice = priceNum - Math.min(priceNum * (discountValue / 100), maxDiscount);
        }
        dText = bestGlobalOffer.title ||
          (isFlat ? `FLAT ₹${discountValue} OFF` : `${discountValue}% OFF`);
      } else if (restaurant?.discount > 0) {
        discountedPrice = priceNum * (1 - restaurant.discount / 100);
        dText = `${restaurant.discount}% OFF`;
      } else {
        const matchingRule = (restaurant?.discountRules || []).find((rule) => {
          const value = Number(rule.conditionValue);
          return (
            (rule.conditionType === "PRICE_ABOVE" && priceNum > value) ||
            (rule.conditionType === "PRICE_BELOW" && priceNum < value)
          );
        });
        if (matchingRule) {
          const discountValue = matchingRule.discountValue || 0;
          discountedPrice = priceNum * (1 - discountValue / 100);
          dText = `${discountValue}% OFF`;
        }
      }

      return { name: item.name, price: priceNum, discountedPrice, dText };
    })
    .filter((item) => item.discountedPrice !== null && item.discountedPrice < item.price)
    .slice(0, 5);
}

export function RestaurantOfferBanner({ restaurant }) {
  const carouselState = useContext(RestaurantCarouselStateContext);
  const activeSlide = carouselState?.activeSlide || null;
  const offerDetails = useMemo(
    () => resolveSlideOffer(restaurant, activeSlide),
    [restaurant, activeSlide],
  );

  if (!activeSlide || !offerDetails) return null;

  const offerItem = {
    ...activeSlide,
    price: offerDetails.originalPrice,
    discountedPrice: offerDetails.discountedPrice,
    offerText: offerDetails.offerText,
  };

  return (
    <div className="mb-2 w-full overflow-hidden lg:mb-3">
      <div className="relative h-[30px] w-full overflow-hidden">
        <AnimatePresence mode="wait">
          <motion.div
            key={`${activeSlide.id || activeSlide.name}-${offerDetails.offerText}`}
            initial={{ y: 12, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -12, opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="absolute inset-0 flex w-full items-center"
          >
            <OfferBannerContent item={offerItem} />
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

/** One picture, with a shimmer until it is there. */
function Slide({ src, alt, load, first, priority, onFail }) {
  const [loaded, setLoaded] = useState(false);
  return (
    <div className="relative h-full w-full bg-gray-200">
      {load && (
        <img
          // From the cache a picture can be complete before onLoad is listening (WebView).
          ref={(img) => {
            if (img?.complete && img.naturalWidth > 0) setLoaded(true);
          }}
          src={src}
          alt={alt}
          className="h-full w-full object-cover"
          loading={first && !priority ? "lazy" : "eager"}
          fetchPriority={first && priority ? "high" : "low"}
          decoding="async"
          draggable={false}
          onLoad={() => setLoaded(true)}
          onError={onFail}
        />
      )}
      {load && !loaded && (
        <div className="absolute inset-0 animate-pulse bg-gradient-to-r from-gray-200 via-gray-100 to-gray-200" />
      )}
    </div>
  );
}

// swipe={false}: inside a row that is swiped as a whole; the pictures then only change by themselves.
const RestaurantImageCarousel = React.memo(
  ({
    restaurant,
    priority = false,
    autoPlay = false,
    swipe = true,
    backendOrigin = "",
    className = "h-52 sm:h-60 md:h-64 lg:h-72 xl:h-80",
    roundedClass = "rounded-t-md",
    showRecommended = true,
    onSlideClick = null,
  }) => {
    const carouselState = useContext(RestaurantCarouselStateContext);
    const setSyncedActiveSlide = carouselState?.setActiveSlide;

    const withCacheBuster = useCallback(
      (url) => {
        if (typeof url !== "string" || !url) return "";
        if (/^data:/i.test(url) || /^blob:/i.test(url)) return url;

        // Resolve relative URLs (e.g. /uploads/...) so they load on mobile when backend is different from frontend.
        const isRelative = !/^(https?:|\/\/|data:|blob:)/i.test(url.trim());
        const resolvedUrl =
          backendOrigin && isRelative
            ? `${backendOrigin.replace(/\/$/, "")}${url.startsWith("/") ? url : `/${url}`}`
            : url;

        // Do not mutate signed URLs (legacy S3/Cloudfront/Firebase links can break if query changes).
        const hasSignedParams =
          /[?&](X-Amz-|Signature=|Expires=|AWSAccessKeyId=|GoogleAccessId=|token=|sig=|se=|sp=|sv=)/i.test(
            resolvedUrl,
          );
        if (hasSignedParams) return resolvedUrl;

        try {
          const parsed = new URL(resolvedUrl, window.location.origin);
          return parsed.toString();
        } catch {
          return resolvedUrl;
        }
      },
      [backendOrigin],
    );

    const slides = useMemo(() => {
      const result = [];
      // showRecommended={false}: show only the restaurant's own photos (no dish slides)
      const recItems = showRecommended && Array.isArray(restaurant?.recommendedItems) ? restaurant.recommendedItems : [];

      // Add recommended food items
      recItems.forEach((item) => {
        const rawImg = item?.image || item?.imageUrl || item?.photoUrl;
        if (typeof rawImg === "string" && rawImg.trim()) {
          result.push({
            url: withCacheBuster(rawImg.trim()),
            id: item.id || item._id,
            name: item.name || "Recommended Dish",
            price: item.price || 0,
            foodType: item.foodType,
            discountPercent: item.discountPercent,
            isRecommended: true,
          });
        }
      });

      // If recommended food images exist, show ONLY recommended dishes
      if (result.length > 0) {
        return result;
      }

      // Fallback: If no recommended items exist, use regular restaurant cover images
      let sourceImages = [];
      if (Array.isArray(restaurant?.images) && restaurant.images.length > 0) {
        sourceImages = restaurant.images;
      } else if (Array.isArray(restaurant?.coverImages) && restaurant.coverImages.length > 0) {
        sourceImages = restaurant.coverImages;
      } else if (restaurant?.image) {
        sourceImages = [restaurant.image];
      } else if (restaurant?.profileImage) {
        const pUrl = typeof restaurant.profileImage === "string" ? restaurant.profileImage : (restaurant.profileImage?.url || "");
        if (pUrl) sourceImages = [pUrl];
      }

      const validImages = sourceImages
        .map((img) => (typeof img === "string" ? img : (img?.url || img?.secure_url || "")))
        .filter((img) => typeof img === "string" && img.trim() && !img.includes("xv4gkshv"))
        .map((img) => img.trim());

      validImages.forEach((img) => {
        const processedUrl = withCacheBuster(img);
        if (!result.some((s) => s.url === processedUrl)) {
          result.push({
            url: processedUrl,
            isRecommended: false,
          });
        }
      });

      if (result.length === 0) {
        const seedStr = String(restaurant?.id || restaurant?.mongoId || restaurant?._id || restaurant?.name || "food");
        let hash = 0;
        for (let i = 0; i < seedStr.length; i++) {
          hash = (hash << 5) - hash + seedStr.charCodeAt(i);
          hash |= 0;
        }
        const fallbackIdx = Math.abs(hash) % foodImages.length;
        result.push({
          url: foodImages[fallbackIdx] || foodImages[0],
          isRecommended: false,
        });
      }

      return result;
    }, [showRecommended, restaurant?.recommendedItems, restaurant?.images, restaurant?.coverImages, restaurant?.image, restaurant?.profileImage, withCacheBuster]);

    const [failed, setFailed] = useState([]);
    const pictures = useMemo(() => slides.filter((slide) => !failed.includes(slide.url)), [slides, failed]);
    const [index, setIndex] = useState(0);
    const strip = useRef(null);
    const currentSlide = pictures[index] || pictures[0] || null;

    useEffect(() => {
      setSyncedActiveSlide?.(currentSlide);
    }, [setSyncedActiveSlide, currentSlide]);

    return (
      <div
        className={`relative ${className} w-full overflow-hidden ${roundedClass} flex-shrink-0 group`}
        onClick={(event) => {
          if (onSlideClick && currentSlide) onSlideClick(currentSlide, event);
        }}
      >
        <div className="absolute inset-0 transition-transform duration-700 ease-out group-hover:scale-110">
          <SlideStrip
            key={restaurant?.id || restaurant?.slug}
            ref={strip}
            count={pictures.length}
            every={autoPlay ? 2500 : 0}
            swipe={swipe}
            onChange={setIndex}
          >
            {(i, near) => (
              <Slide
                key={pictures[i].url}
                src={pictures[i].url}
                alt={`${restaurant?.name || "Restaurant"} - Image ${i + 1}`}
                load={near}
                first={i === 0}
                priority={priority}
                onFail={() => setFailed((urls) => [...urls, pictures[i].url])}
              />
            )}
          </SlideStrip>
        </div>

        {/* Veg / non-veg marker for the currently visible dish */}
        {currentSlide?.isRecommended && currentSlide?.foodType && (
          <div
            className={`absolute left-3 top-3 z-20 flex h-7 w-7 items-center justify-center rounded-md border-2 bg-white/95 shadow-lg pointer-events-none ${
              currentSlide.foodType === "Veg" ? "border-green-600" : "border-red-600"
            }`}
            title={currentSlide.foodType === "Veg" ? "Vegetarian" : "Non-vegetarian"}
          >
            <div className={`h-3 w-3 rounded-full ${currentSlide.foodType === "Veg" ? "bg-green-600" : "bg-red-600"}`} />
          </div>
        )}

        {/* Recommended Dish Floating Tag */}
        {currentSlide?.isRecommended && currentSlide?.name && (
          <div className={`absolute top-3 z-10 flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/75 backdrop-blur-md text-white text-[11px] font-bold shadow-lg border border-amber-400/40 pointer-events-none ${currentSlide.foodType ? "left-12" : "left-3"}`}>
            <Sparkles className="w-3 h-3 text-amber-400 fill-amber-400 shrink-0" />
            <span className="truncate max-w-[140px] sm:max-w-[190px]">{currentSlide.name}</span>
            {currentSlide.price > 0 && (
              <span className="text-amber-300 font-extrabold ml-0.5">₹{Math.round(currentSlide.price)}</span>
            )}
          </div>
        )}

        {pictures.length === 0 && (
          <div className="absolute inset-0 z-[2] flex items-center justify-center bg-gray-100">
            <span className="text-xs text-gray-500">Image unavailable</span>
          </div>
        )}

        {/* Image Indicators - only show if more than 1 image */}
        {pictures.length > 1 && (
          <div className="absolute bottom-2.5 right-2.5 flex items-center gap-1 rounded-full bg-black/35 px-1.5 py-1 backdrop-blur-sm z-10">
            {pictures.map((slide, i) => (
              <button
                key={`${i}-${slide.url}`}
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  strip.current?.show(i);
                }}
                className="flex items-center justify-center focus:outline-none group/btn"
                aria-label={`Go to image ${i + 1}`}
              >
                <div
                  className={`h-1.5 rounded-full transition-all duration-300 ${
                    i === index ? "w-4 bg-white" : "w-1.5 bg-white/55 group-hover/btn:bg-white/80"
                  }`}
                />
              </button>
            ))}
          </div>
        )}

        {/* Gradient Overlay on Hover */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100" />

        {/* Shine Effect */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent -translate-x-full transition-transform duration-1000 group-hover:animate-shine" />
      </div>
    );
  },
);

RestaurantImageCarousel.displayName = "RestaurantImageCarousel";

export default RestaurantImageCarousel;
