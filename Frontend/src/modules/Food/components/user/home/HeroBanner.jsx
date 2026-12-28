import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { HeroBannerSkeleton } from "@food/components/ui/loading-skeletons";
import SlideStrip from "@food/components/user/SlideStrip";

export default function HeroBanner({ images = [], bannersData = [], loading = false }) {
  const navigate = useNavigate();
  const strip = useRef(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  // A mouse cannot scroll the strip by dragging, so a drag moves it by one slide.
  const mouse = useRef({ from: null, dragged: false });

  const handleMouseUp = (event) => {
    const { from } = mouse.current;
    mouse.current = { from: null, dragged: false };
    if (from === null || images.length <= 1) return;
    const moved = event.clientX - from;
    if (Math.abs(moved) <= 50) return;
    mouse.current.dragged = true;
    strip.current?.show((currentIndex + (moved > 0 ? images.length - 1 : 1)) % images.length);
  };

  const openBanner = (index) => {
    if (mouse.current.dragged) {
      mouse.current.dragged = false;
      return;
    }
    const restaurant = bannersData[index]?.linkedRestaurants?.[0];
    if (restaurant) navigate(`/restaurants/${restaurant.slug || restaurant.restaurantId || restaurant._id}`);
  };

  if (loading) {
    return (
      <div className="px-4 py-2">
        <HeroBannerSkeleton className="w-full aspect-[21/9] rounded-2xl" />
      </div>
    );
  }

  if (images.length === 0) return null;

  return (
    <div className="px-4 py-2">
      <div
        data-home-hero-shell="true"
        className="relative w-full overflow-hidden rounded-2xl shadow-sm group cursor-pointer bg-white"
        onMouseDown={(event) => {
          mouse.current = { from: event.clientX, dragged: false };
        }}
        onMouseUp={handleMouseUp}
      >
        <div className="relative z-0 w-full min-h-[180px] sm:min-h-[220px] lg:min-h-[260px] bg-gray-50 dark:bg-[#111]">
          <div className="absolute inset-0 z-10 pointer-events-none overflow-hidden">
            <div
              className="absolute inset-0 bg-gradient-to-r from-transparent via-white/30 to-transparent skew-x-[-20deg] w-[150%] h-full animate-explore-shine"
              style={{ animationDuration: "2.5s" }}
            />
          </div>
          <div className="absolute inset-0">
            <SlideStrip ref={strip} count={images.length} every={3500} onChange={setCurrentIndex}>
              {(index, near) => (
                <button
                  type="button"
                  className="flex h-full w-full cursor-pointer items-center justify-center border-0 bg-transparent p-0"
                  onClick={() => openBanner(index)}
                  aria-label={`Open hero banner ${index + 1}`}
                >
                  {near && (
                    <img
                      src={images[index]}
                      alt={`Hero Banner ${index + 1}`}
                      className="w-full h-auto max-h-[250px] sm:max-h-[300px] lg:max-h-[350px] object-contain"
                      fetchPriority={index === 0 ? "high" : "low"}
                      draggable={false}
                    />
                  )}
                </button>
              )}
            </SlideStrip>
          </div>
        </div>

        {images.length > 1 && (
          <div className="absolute bottom-3 left-1/2 z-30 flex -translate-x-1/2 gap-1.5 pointer-events-none">
            {images.map((_, index) => (
              <span
                key={`dot-${index}`}
                className={`h-1.5 rounded-full transition-all duration-500 ${
                  index === currentIndex
                    ? "w-4 bg-white/90"
                    : "w-1.5 bg-white/40"
                }`}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
