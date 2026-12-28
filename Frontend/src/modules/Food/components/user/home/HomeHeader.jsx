import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { MapPin, ChevronDown, Search, Mic, Bell, CheckCircle2, Tag, Gift, AlertCircle, Clock, BellOff, X, IndianRupee } from 'lucide-react';
import {
  Popover,
  PopoverContent,
  PopoverTrigger
} from "@food/components/ui/popover";
import { Badge } from "@food/components/ui/badge";
import { Avatar, AvatarFallback } from "@food/components/ui/avatar";
import foodIcon from "@food/assets/category-icons/food.png";
import quickIcon from "@food/assets/category-icons/quick.png";
import taxiIcon from "@food/assets/category-icons/taxi.png";
import hotelIcon from "@food/assets/category-icons/hotel.png";
import useNotificationInbox from "@food/hooks/useNotificationInbox";
import { readSavedNotifications } from "@food/utils/savedNotifications";
import ServiceSwitch from "../../../../Grocery/user/ServiceSwitch";
import { useGrocerySettings } from "../../../../Grocery/user/api";

const ICON_MAP = {
  CheckCircle2,
  Tag,
  Gift,
  AlertCircle
};

/** Search examples taking turns. Its own part, so that only this line is drawn again, not the whole page. */
function SearchHint({ examples = [], className }) {
  const [at, setAt] = useState(0);
  useEffect(() => {
    if (examples.length < 2) return undefined;
    const timer = setInterval(() => {
      if (!document.hidden) setAt((i) => (i + 1) % examples.length);
    }, 2000);
    return () => clearInterval(timer);
  }, [examples.length]);
  return (
    <AnimatePresence mode="wait">
      <motion.span
        key={at}
        initial={{ y: 8, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: -8, opacity: 0 }}
        transition={{ duration: 0.2 }}
        className={className}
      >
        {examples[at] || 'Search'}
      </motion.span>
    </AnimatePresence>
  );
}

export default function HomeHeader({
  activeTab,
  setActiveTab,
  location,
  savedAddressText,
  handleLocationClick,
  handleSearchFocus,
  placeholders,
  vegMode = false,
  handleVegModeChange,
  isCategoryStuck = false,
  handleVoiceSearchClick,
  pushSearchDown = false
}) {
  const groceryOn = Boolean(useGrocerySettings()?.isEnabled);
  const [notifications, setNotifications] = useState(readSavedNotifications);
  const {
    items: broadcastNotifications,
    unreadCount: broadcastUnreadCount,
    dismiss: dismissBroadcastNotification,
  } = useNotificationInbox("user", { limit: 20 });

  useEffect(() => {
    const syncNotifications = () => setNotifications(readSavedNotifications());

    window.addEventListener('notificationsUpdated', syncNotifications);

    return () => window.removeEventListener('notificationsUpdated', syncNotifications);
  }, []);

  const mergedNotifications = useMemo(() => {
    const localItems = Array.isArray(notifications)
      ? notifications.map((item) => ({ ...item, source: "local" }))
      : [];
    const broadcastItems = (broadcastNotifications || []).map((item) => ({
      ...item,
      source: "broadcast",
      time: item.createdAt
        ? new Date(item.createdAt).toLocaleString("en-IN", {
          day: "2-digit",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
          hour12: true,
        })
        : "Just now",
      type: "broadcast",
      icon: "Bell",
      iconColor: "text-blue-600",
    }));

    return [...broadcastItems, ...localItems].sort(
      (a, b) =>
        new Date(b.createdAt || b.timestamp || 0).getTime() -
        new Date(a.createdAt || a.timestamp || 0).getTime()
    );
  }, [broadcastNotifications, notifications]);

  const unreadCount = notifications.filter(n => !n.read).length + broadcastUnreadCount;

  const handleDeleteNotification = (id, source = "local") => {
    if (source === "broadcast") {
      dismissBroadcastNotification(id);
      return;
    }
    setNotifications((prev) => {
      const next = prev.filter((notification) => notification.id !== id);
      localStorage.setItem('food_user_notifications', JSON.stringify(next));
      window.dispatchEvent(new CustomEvent('notificationsUpdated', { detail: { count: next.filter((n) => !n.read).length } }));
      return next;
    });
  };

  return (
    <>
      <div id="home-header-loc-row" className="relative pt-2 pb-0 px-4 transition-all duration-700 overflow-hidden bg-transparent shadow-none">
        {/* Subtle Artistic Glows - Adds depth without being 'boring' */}
        <div className="absolute top-[-20%] right-[-10%] w-48 h-48 bg-primary/5 blur-[80px] rounded-full pointer-events-none" />
        <div className="absolute bottom-[-20%] left-[-10%] w-48 h-48 bg-[#48c479]/5 blur-[80px] rounded-full pointer-events-none" />

        {/* Main Header Content */}
        <div className="relative z-10 space-y-2.5">
          {/* Row 1: Location, Toggle, and Notifications */}
        <div className="flex items-center justify-between gap-3">
          {/* Location Selector */}
          <div
            className="flex items-center gap-2 cursor-pointer group min-w-0 flex-1"
            onClick={handleLocationClick}
          >
            <div className="relative h-10 w-10 flex-shrink-0 group-active:scale-95 transition-transform">
              <span aria-hidden="true" className="absolute inset-0 rounded-full bg-[rgba(212,175,55,0.55)] animate-[sx-pulse_2.2s_ease-in-out_infinite]" />
              <span className="relative flex h-10 w-10 items-center justify-center rounded-full bg-[linear-gradient(135deg,#F3D27A,#B8902A)]">
                <MapPin className="h-[20px] w-[20px] text-[#0B0B0B]" strokeWidth={2.4} />
              </span>
            </div>
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-1">
                <span className="text-[15px] sm:text-[16px] font-bold text-white truncate tracking-tight">
                  {(() => {
                    const area = location?.area || location?.subLocality || location?.mainTitle || location?.neighborhood;
                    const city = (location?.city || "").toLowerCase();
                    const state = (location?.state || "").toLowerCase();

                    if (area && !/^-?\d+(\.\d+)?$/.test(area.trim())) {
                      const areaLower = area.toLowerCase();
                      if (areaLower !== city && areaLower !== state) {
                        return area;
                      }
                    }
                    
                    // Fallback to a part of the address if area is missing or redundant
                    if (location?.address && location.address !== "Select location") {
                      const parts = location.address.split(',').map(p => p.trim());
                      // Take the first part that isn't city or state
                      for (const part of parts) {
                        const partLower = part.toLowerCase();
                        if (partLower && 
                            partLower !== city && 
                            partLower !== state && 
                            !/^-?\d/.test(part) &&
                            part.length > 2) {
                          return part;
                        }
                      }
                    }
                    
                    return location?.area || location?.city || "Select Location";
                  })()}
                </span>
                <ChevronDown className="h-[16px] w-[16px] text-[#F3D27A] flex-shrink-0 transition-transform group-hover:translate-y-0.5" strokeWidth={2.5} />
              </div>
              
              <span className="text-[11px] font-medium text-white/80 uppercase truncate leading-tight mt-0.5">
                {(() => {
                  const addr = location?.formattedAddress || location?.address || "";
                  if (addr && addr.length > 5 && addr !== "Select location") {
                     return addr;
                  }
                  
                  const state = location?.state || "";
                  const pincode = location?.pincode || "";
                  
                  if (state && pincode) return `${state}, ${pincode}`;
                  if (state) return state;
                  if (pincode) return pincode;
                  
                  return "Pinpoint location";
                })()}
              </span>
            </div>
          </div>

          {/* Right Actions: Bell */}
          <div className="flex items-center gap-2.5">
 
            <Popover>
              <PopoverTrigger asChild>
                <div className="h-10 w-10 relative flex items-center justify-center rounded-full bg-black/45 backdrop-blur-md border border-[#F3D27A]/50 cursor-pointer active:scale-90 transition-all">
                  <Bell className="h-[18px] w-[18px] text-[#F3D27A]" />
                  {unreadCount > 0 && (
                    <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-[#D4AF37] border-2 border-[#0B0B0B] animate-pulse" />
                  )}
                </div>
              </PopoverTrigger>
              <PopoverContent className="w-80 p-0 overflow-hidden border-none shadow-2xl rounded-2xl mt-2" align="end">
                <div className="bg-white dark:bg-gray-900">
                  <div className="p-4 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between bg-gray-50/50 dark:bg-gray-800/50">
                    <h3 className="font-bold text-gray-900 dark:text-white flex items-center gap-2">
                      Notifications
                      {unreadCount > 0 && (
                        <Badge variant="secondary" className="bg-orange-100 text-primary border-none text-[10px] h-4">
                          {unreadCount} New
                        </Badge>
                      )}
                    </h3>
                  </div>
                  <div className="max-h-96 overflow-y-auto">
                    {mergedNotifications.length > 0 ? (
                      mergedNotifications.slice(0, 5).map((notif) => {
                        const Icon = ICON_MAP[notif.icon] || Bell;
                        return (
                          <div key={notif.id} className="p-4 flex items-start gap-3 border-b border-gray-50 dark:border-gray-800 hover:bg-gray-50 transition-colors">
                            <div className="mt-1 p-2 rounded-full bg-gray-100 text-primary">
                              <Icon className="h-4 w-4" />
                            </div>
                            <div className="flex-1 min-w-0">
                               <p className="text-sm font-bold text-gray-900 dark:text-white truncate">{notif.title}</p>
                               <p className="text-xs text-gray-500 line-clamp-1">{notif.message}</p>
                            </div>
                          </div>
                        )
                      })
                    ) : (
                      <div className="p-8 text-center flex flex-col items-center gap-2">
                        <BellOff className="h-10 w-10 text-gray-200" />
                        <p className="text-xs text-gray-400 font-medium">All caught up!</p>
                      </div>
                    )}
                  </div>
                  <div className="p-3 bg-gray-50 dark:bg-gray-800/50 text-center">
                    <Link to="/food/user/notifications" className="text-xs font-bold text-gray-400">View All</Link>
                  </div>
                </div>
              </PopoverContent>
            </Popover>
          </div>
        </div>

        <ServiceSwitch side="food" />
        </div>
      </div>

      {/* Sticky Search Bar and Veg Toggle */}
      <div id="home-header-search-row" className={`relative sticky z-[60] px-1 transition-all duration-300 pointer-events-none ${pushSearchDown ? (groceryOn ? 'mt-[186px] sm:mt-[192px]' : 'mt-[238px] sm:mt-[244px]') : 'mt-0 sm:mt-1'} ${isCategoryStuck ? 'top-0 pt-2 pb-2 bg-[#FAF8F3]/85 dark:bg-[#0a0a0a]/85 backdrop-blur-xl' : 'top-2 pt-1 pb-5 bg-transparent'}`}>
        <div className="flex items-center gap-2.5 w-[96%] mx-auto pointer-events-auto">
          {/* Search Bar */}
          <div
            className={`relative overflow-hidden backdrop-blur-xl backdrop-saturate-150 rounded-[18px] flex items-center pl-4 pr-3 border cursor-pointer active:scale-[0.98] transition-all duration-300 flex-1 h-[52px] ${isCategoryStuck ? 'bg-white/75 dark:bg-white/10 border-[#D4AF37]/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_8px_24px_-12px_rgba(23,19,11,0.22)]' : 'bg-white/[0.14] border-[#F3D27A]/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.38),0_10px_28px_-12px_rgba(0,0,0,0.45)] hover:bg-white/[0.2] hover:border-[#F3D27A]/70'}`}
            onClick={handleSearchFocus}
          >
            <Search className={`relative h-[19px] w-[19px] mr-2.5 shrink-0 ${isCategoryStuck ? 'text-[#8C6914] dark:text-[#F3D27A]' : 'text-[#F3D27A]'}`} strokeWidth={2.3} />
            
            <div className="flex-1 overflow-hidden relative h-5">
              <SearchHint
                examples={placeholders}
                className={`absolute inset-0 text-[13px] font-semibold truncate flex items-center ${isCategoryStuck ? 'text-gray-800 dark:text-white' : 'text-white/95'}`}
              />
            </div>

            <div className="relative flex items-center gap-2 pl-2">
              <div className={`h-5 w-[1px] ${isCategoryStuck ? 'bg-[#8C6914]/25 dark:bg-white/20' : 'bg-white/25'}`} />
              <Mic 
                className={`h-[19px] w-[19px] ${isCategoryStuck ? 'text-[#8C6914] dark:text-[#F3D27A]' : 'text-[#F3D27A]'}`} 
                onClick={(e) => {
                  e.stopPropagation();
                  handleVoiceSearchClick?.();
                }}
              />
            </div>
          </div>

          {/* Veg Toggle (Stacked Pill Switch) */}
          <div 
            className={`relative overflow-hidden flex flex-col items-center justify-center gap-1 cursor-pointer active:scale-95 transition-all duration-300 shrink-0 w-[72px] h-[52px] backdrop-blur-xl backdrop-saturate-150 rounded-[18px] border ${isCategoryStuck ? (vegMode ? 'bg-white/75 dark:bg-white/10 border-[#067647]/65' : 'bg-white/75 dark:bg-white/10 border-black/10 dark:border-white/20') + ' shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_8px_24px_-12px_rgba(23,19,11,0.2)]' : (vegMode ? 'bg-[#067647]/28 border-[#4ADE80]/70' : 'bg-white/[0.14] border-white/30') + ' shadow-[inset_0_1px_0_rgba(255,255,255,0.38),0_10px_28px_-12px_rgba(0,0,0,0.45)]'}`}
            onClick={() => handleVegModeChange?.(!vegMode)}
          >
            <div className={`relative text-[9px] font-extrabold leading-none tracking-wider text-center ${isCategoryStuck ? (vegMode ? 'text-[#067647] dark:text-[#4ADE80]' : 'text-gray-700 dark:text-white/90') : (vegMode ? 'text-[#86EFAC]' : 'text-white/90')}`}>
              VEG MODE
            </div>
            <div className={`relative w-[38px] h-[19px] rounded-full transition-colors duration-300 border ${vegMode ? 'bg-[#0B9A5E] border-[#4ADE80]/50' : isCategoryStuck ? 'bg-black/15 border-black/10 dark:bg-white/20 dark:border-white/25' : 'bg-white/20 border-white/30'}`}>
              <div className={`absolute top-[1.5px] left-[1.5px] w-[14px] h-[14px] rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.35)] transition-transform duration-300 ease-[cubic-bezier(.2,.8,.2,1)] ${vegMode ? 'translate-x-[19px]' : 'translate-x-0'}`} />
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
