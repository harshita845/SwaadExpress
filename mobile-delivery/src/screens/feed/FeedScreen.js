// Feed tab = DeliveryHomeV2 with tab="feed": the coloured top header + status strip, then either the
// live map (online) with its FABs and the "Location unavailable" card, or the offline hero.
// Going online follows the web: GPS fix (else "Please enable your GPS for current location") ->
// "Verify Identity" selfie + address -> PATCH availability (DeliveryContext.goOnline). Native first shows
// what the location is used for and asks for consent (Google Play; LocationConsentDialog).
// The order panels (offer, pickup, drop, verification, summary) are shell overlays
// (components/shell/ShellOverlays). Not ported: the Play/simulation FAB, the SIM button and the
// "Navigation2" FAB (it only switched the web map to one-finger "greedy" gestures, native default).
import { router } from "expo-router";
import { Minus, Plus, Target } from "lucide-react-native";
import { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getProfile } from "../../api/auth";
import { getEmergencyHelp } from "../../api/profile";
import LocationConsentDialog from "../../components/feed/LocationConsentDialog";
import FeedHeader from "../../components/feed/FeedHeader";
import { EmergencySheet, NotificationsSheet } from "../../components/feed/FeedSheets";
import LiveMap from "../../components/feed/LiveMap";
import OfflineHero from "../../components/feed/OfflineHero";
import PhotoUploadModal from "../../components/feed/PhotoUploadModal";
import useNotificationInbox from "../../components/feed/useNotificationInbox";
import { BANNER_TOP } from "../../components/grocery/GroceryJobs";
import { groceryJobs, useGroceryJobs } from "../../components/grocery/store";
import { legKey, progressOf, tripOf } from "../../components/grocery/trip";
import { useTabBarHeight } from "../../components/shell/DeliveryTabBar";
import { setModalMinimized, useCoverHeight, useShellState } from "../../components/shell/shellStore";
import Screen from "../../components/ui/Screen";
import Text from "../../components/ui/Text";
import { toast } from "../../components/ui/Toast";
import { useDelivery } from "../../context/DeliveryContext";
import { TRIP_STATUS } from "../../lib/delivery/orders";
import { brand, tw } from "../../theme/tokens";

const EMPTY_NUMBERS = { medicalEmergency: "", accidentHelpline: "", contactPolice: "", insurance: "", teamLeader: "" };

export default function FeedScreen() {
  const {
    isOnline,
    goingOnline,
    prepareGoOnline,
    goOnline,
    goOffline,
    locationConsentOpen,
    answerLocationConsent,
    locationError,
    riderLocation,
    activeOrder,
    tripStatus,
    visibleOffer,
    tripDistance,
    eta,
    cashLimitNotice,
    setActivePolyline,
  } = useDelivery();
  const { showVerification, headerHeight, cardHeight, bannerHeight } = useShellState();
  const insets = useSafeAreaInsets();
  const tabBarHeight = useTabBarHeight();
  const onHeaderLayout = useCoverHeight("headerHeight");

  // Without a food order the map and the header show the grocery job, unless its own screen is open.
  const { active: groceryActive, openKey, route: groceryRoute } = useGroceryJobs();
  const groceryJob = activeOrder ? null : groceryActive[0];
  const groceryTrip = useMemo(() => (groceryJob && !openKey ? tripOf(groceryJob) : null), [groceryJob, openKey]);
  let progress = null;
  if (activeOrder) progress = { metres: tripDistance, eta };
  else if (groceryJob) progress = progressOf(groceryJob, riderLocation, groceryRoute);

  // What covers the map: the header (the map begins 120 px above it), the grocery bar below that, and the
  // trip card, or else the round buttons and the minimised bar. The pickup card reaches over the tab bar,
  // the hand-over card floats 27 px above it.
  const isPickup = tripStatus === TRIP_STATUS.PICKING_UP || tripStatus === TRIP_STATUS.REACHED_PICKUP;
  const edges = {
    top: 120 + (bannerHeight ? insets.top + BANNER_TOP + bannerHeight : headerHeight),
    bottom: cardHeight ? cardHeight + (isPickup ? -tabBarHeight : 27) : 90,
    left: 0,
    right: cardHeight ? 0 : 72,
  };
  const inbox = useNotificationInbox({ limit: 20 });

  const [profileImage, setProfileImage] = useState(null);
  const [emergencyNumbers, setEmergencyNumbers] = useState(EMPTY_NUMBERS);
  const [showEmergency, setShowEmergency] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showPhotoModal, setShowPhotoModal] = useState(false);
  const [checkingGps, setCheckingGps] = useState(false);
  const [zoom, setZoom] = useState(14);
  const mapRef = useRef(null);

  // Emergency numbers + profile photo (web "Navbar Data Fetch").
  useEffect(() => {
    let alive = true;
    Promise.all([getEmergencyHelp(), getProfile()])
      .then(([emergencyRes, profileRes]) => {
        if (!alive) return;
        if (emergencyRes?.success && emergencyRes.data) setEmergencyNumbers({ ...EMPTY_NUMBERS, ...emergencyRes.data });
        const profile = profileRes?.data?.profile;
        if (profileRes?.success && profile) setProfileImage(profile.profileImage?.url || profile.documents?.photo || null);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const handleToggle = async () => {
    if (isOnline) {
      goOffline();
      return;
    }
    if (checkingGps) return;
    setCheckingGps(true);
    try {
      await prepareGoOnline(); // the location text, then Android's question
      setShowPhotoModal(true);
    } catch (err) {
      if (err?.code === "NO_CONSENT") toast.info("To get orders, switch online and agree to location use.");
      else toast.error("Please enable your GPS for current location");
    } finally {
      setCheckingGps(false);
    }
  };

  const handleUpload = async (base64, address, coords) => {
    try {
      await goOnline({ selfieBase64: base64, address, coords });
      setShowPhotoModal(false);
    } catch {
      toast.error("Failed to start shift. Please try again.");
    }
  };

  const handleMapClick = () => {
    if (activeOrder || visibleOffer || showVerification) setModalMinimized(true);
  };

  return (
    <Screen edges={[]} background="#ffffff" statusBarStyle="light">
      <View style={styles.body}>
        {isOnline ? (
          <>
            {/* Web: the map sits in `absolute inset-0 top-[-120px]`, under the header. Hidden behind the
                grocery job screen: two maps on top of each other mix on Android. */}
            <View style={[styles.mapLayer, openKey ? styles.hidden : null]}>
              <LiveMap
                mapRef={mapRef}
                trip={groceryTrip}
                edges={edges}
                onMapClick={handleMapClick}
                onPolylineReceived={(polyline, road) =>
                  groceryTrip ? groceryJobs.setRoute(legKey(groceryJob), polyline, road) : setActivePolyline(polyline, road)
                }
                zoom={zoom}
              />
            </View>

            {locationError ? (
              <View style={styles.locError}>
                <Text style={styles.locErrorTitle}>Location unavailable</Text>
                <Text style={styles.locErrorText}>{locationError}</Text>
              </View>
            ) : null}

            <View style={styles.fabs}>
              <View style={styles.zoomBox}>
                <Pressable
                  onPress={() => setZoom((z) => Math.min(22, z + 1))}
                  style={({ pressed }) => [styles.zoomBtn, styles.zoomDivider, pressed && styles.pressed]}
                  accessibilityLabel="Zoom in"
                >
                  <Plus size={20} color={tw.gray900} strokeWidth={2.75} />
                </Pressable>
                <Pressable
                  onPress={() => setZoom((z) => Math.max(8, z - 1))}
                  style={({ pressed }) => [styles.zoomBtn, pressed && styles.pressed]}
                  accessibilityLabel="Zoom out"
                >
                  <Minus size={20} color={tw.gray900} strokeWidth={2.75} />
                </Pressable>
              </View>
              <Pressable
                onPress={() => mapRef.current?.centerOnRider()}
                style={({ pressed }) => [styles.fab, pressed && styles.pressed]}
                accessibilityLabel="Centre on my location"
              >
                <Target size={28} color={tw.gray900} />
              </Pressable>
            </View>
          </>
        ) : (
          <OfflineHero />
        )}
      </View>

      <FeedHeader
        profileImage={profileImage}
        isOnline={isOnline}
        onToggle={handleToggle}
        toggleBusy={checkingGps || goingOnline}
        unreadCount={inbox.unreadCount}
        onEmergency={() => setShowEmergency(true)}
        onNotifications={() => setShowNotifications(true)}
        activeOrder={activeOrder}
        progress={progress}
        onLayout={onHeaderLayout}
        teamLeader={emergencyNumbers.teamLeader}
        cashLimitNotice={cashLimitNotice}
      />

      <PhotoUploadModal isOpen={showPhotoModal} onClose={() => setShowPhotoModal(false)} onUpload={handleUpload} />
      <LocationConsentDialog
        visible={locationConsentOpen}
        onAgree={() => answerLocationConsent(true)}
        onDecline={() => answerLocationConsent(false)}
        onPrivacy={() => {
          answerLocationConsent(false);
          router.push("/profile/privacy");
        }}
      />
      <EmergencySheet isOpen={showEmergency} onClose={() => setShowEmergency(false)} numbers={emergencyNumbers} />
      <NotificationsSheet isOpen={showNotifications} onClose={() => setShowNotifications(false)} inbox={inbox} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { ...StyleSheet.absoluteFill },
  mapLayer: { position: "absolute", left: 0, right: 0, top: -120, bottom: 0 },
  hidden: { display: "none" },
  locError: {
    position: "absolute",
    top: 180,
    left: 16,
    right: 16,
    zIndex: 110,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#ffc9c9",
    backgroundColor: "rgba(255,255,255,0.95)",
    paddingHorizontal: 16,
    paddingVertical: 12,
    boxShadow: "0px 20px 25px -5px rgba(0,0,0,0.1)",
  },
  locErrorTitle: { fontSize: 10, fontWeight: "900", textTransform: "uppercase", letterSpacing: 1, color: "#e7000b" },
  locErrorText: { marginTop: 4, fontSize: 12, fontWeight: "600", color: tw.gray700 },
  fabs: { position: "absolute", right: 16, bottom: 112, gap: 16, zIndex: 120, alignItems: "flex-end" },
  zoomBox: {
    backgroundColor: "#ffffff",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: brand.dvBorder, // rounded-2xl theme rule (over border-gray-200 + shadow-2xl)
    overflow: "hidden",
    ...brand.cardShadow,
  },
  zoomBtn: { padding: 12 },
  zoomDivider: { borderBottomWidth: 1, borderBottomColor: tw.gray100 },
  fab: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "#ffffff",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: tw.gray100,
    boxShadow: "0px 25px 50px -12px rgba(0,0,0,0.25)",
  },
  pressed: { transform: [{ scale: 0.9 }] },
});
