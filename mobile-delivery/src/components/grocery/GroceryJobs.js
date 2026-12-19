// Grocery jobs over the HomeShell tabs (web Frontend/src/modules/Grocery/delivery/GroceryJobs.jsx):
// the new-offer sheet, the job being worked on, the "well done" dialog, a feed banner, and the
// rider's position for the customer's map. Shows nothing when there is no grocery work; food offers
// and trips stay in DeliveryContext/ShellOverlays and always come first.
import { usePathname } from "expo-router";
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ShoppingBasket,
} from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import {
  AppState,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useDelivery } from "../../context/DeliveryContext";
import { emitLocation, subscribeDeliveryEvents } from "../../lib/socket";
import {
  getRingingKey,
  isRinging,
  OFFER_WINDOW_MS,
  startRing,
  stopRing,
} from "../../lib/ring";
import { gold, tw } from "../../theme/tokens";
import ActionSlider from "../feed/ActionSlider";
import { p } from "../feed/palette";
import { BottomSheet, Dialog } from "../ui/Sheet";
import Text, { useScopedFont } from "../ui/Text";
import { toast } from "../ui/Toast";
import { JobInfo, Stop, Tag } from "./parts";
import { alertFieldsOf, groceryJobs, isReturn, jobKey, money, useGroceryJobs } from "./store";

const SLIDER = "#B8902A";
const LOCATION_EVERY = 5000;
const RING_CHECK = 4000;

/** What the rider does next, and the server call for it. */
export function nextStep(job) {
  if (isReturn(job)) {
    if (job.status === "picked_up")
      return { side: "drop", label: "Handed to the shop", action: "complete" };
    return job.reachedPickupAt
      ? {
          side: "pickup",
          label: "Items collected",
          action: "picked-up",
          needsOtp: true,
        }
      : {
          side: "pickup",
          label: "Reached the customer",
          action: "reached-pickup",
        };
  }
  if (job.status === "out_for_delivery") {
    return job.reachedDropAt
      ? {
          side: "drop",
          label: "Order delivered",
          action: "complete",
          needsOtp: true,
          cash: Number(job.collectCash) || 0,
        }
      : { side: "drop", label: "Reached the customer", action: "reached-drop" };
  }
  if (!job.reachedPickupAt)
    return {
      side: "pickup",
      label: "Reached the shop",
      action: "reached-pickup",
    };
  return {
    side: "pickup",
    label: "Order picked up",
    action: "picked-up",
    waitFor:
      job.status === "accepted" ? "The shop is still packing this order." : "",
  };
}

function OfferSheet({ job, waiting, onLater }) {
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  const take = async () => {
    setBusy(true);
    try {
      await groceryJobs.accept(job);
    } catch (err) {
      toast.error(err?.message || "Could not accept this order");
    } finally {
      setBusy(false);
    }
  };
  return (
    <BottomSheet visible onClose={onLater} style={styles.sheet} maxHeight="92%">
      <View style={styles.offerHead}>
        <View style={styles.flex}>
          <Text style={styles.offerTitle}>
            {isReturn(job) ? "Grocery return pickup" : "New grocery order"}
          </Text>
          {waiting > 1 && (
            <Text style={styles.offerSub}>
              {waiting - 1} more waiting in Orders
            </Text>
          )}
        </View>
        <Pressable
          accessibilityLabel="Decide later"
          onPress={onLater}
          style={styles.headBtn}
        >
          <ChevronDown size={20} color="#fff" />
        </Pressable>
      </View>
      <ScrollView
        style={styles.offerBody}
        contentContainerStyle={{ padding: 20 }}
      >
        <JobInfo job={job} />
      </ScrollView>
      <View
        style={[
          styles.offerFoot,
          { paddingBottom: Math.max(insets.bottom, 20) },
        ]}
      >
        <ActionSlider
          key={busy ? "busy" : "ready"}
          label="Slide to accept"
          successLabel="Accepting"
          color={SLIDER}
          disabled={busy}
          onConfirm={take}
        />
        <Pressable onPress={() => groceryJobs.pass(job)} style={styles.passBtn}>
          <Text style={styles.passText}>Pass this order</Text>
        </Pressable>
      </View>
    </BottomSheet>
  );
}

function JobScreen({ job, onClose }) {
  const insets = useSafeAreaInsets();
  const inputFont = useScopedFont("900");
  const [otp, setOtp] = useState("");
  const [cash, setCash] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tries, setTries] = useState(0);
  const next = nextStep(job);
  const [shownAction, setShownAction] = useState(next.action);
  if (shownAction !== next.action) {
    setShownAction(next.action);
    setOtp("");
    setCash(false);
  }

  const blocked =
    busy ||
    Boolean(next.waitFor) ||
    (next.needsOtp && otp.length < 4) ||
    (next.cash > 0 && !cash);
  const go = async () => {
    setBusy(true);
    const body = next.needsOtp
      ? { otp, ...(isReturn(job) ? {} : { cashCollected: cash }) }
      : undefined;
    try {
      await groceryJobs.step(job, next.action, body);
    } catch (err) {
      toast.error(err?.message || "Please try again");
      groceryJobs.load();
    } finally {
      setBusy(false);
      setTries((n) => n + 1); // puts the slider back to its start
    }
  };

  return (
    <Modal
      visible
      animationType="slide"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.screen}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View
          style={[styles.jobHead, { paddingTop: Math.max(insets.top, 16) + 4 }]}
        >
          <Pressable
            accessibilityLabel="Back"
            onPress={onClose}
            style={styles.headBtn}
          >
            <ChevronDown size={20} color="#fff" />
          </Pressable>
          <View style={styles.flex}>
            <Text style={styles.jobTitle} numberOfLines={1}>
              {job.orderNumber}
            </Text>
            <Text style={styles.offerSub}>You earn {money(job.earning)}</Text>
          </View>
          <Tag job={job} />
        </View>
        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.jobBody}
          keyboardShouldPersistTaps="handled"
        >
          <Stop job={job} side="pickup" active={next.side === "pickup"} />
          <Stop job={job} side="drop" active={next.side === "drop"} />
          {Boolean(job.instructions) && (
            <Text style={styles.note}>
              <Text style={[styles.note, { fontWeight: "700" }]}>Note: </Text>
              {job.instructions}
            </Text>
          )}
          <View style={styles.items}>
            <Text style={styles.itemsTitle}>
              {isReturn(job) ? "Items to collect" : "Items"}
            </Text>
            {(job.items || []).map((item, n) => (
              <View key={n} style={styles.itemRow}>
                <Text style={styles.itemQty}>{item.quantity} ×</Text>
                <Text style={styles.flex}>
                  {item.name}
                  {Boolean(item.variantName) && (
                    <Text style={{ color: tw.gray500 }}>
                      {" "}
                      ({item.variantName})
                    </Text>
                  )}
                </Text>
              </View>
            ))}
          </View>
          {!isReturn(job) &&
            next.side === "drop" &&
            Number(job.collectCash) > 0 &&
            !next.needsOtp && (
              <Text style={[styles.note, { backgroundColor: p.amber50 }]}>
                Collect {money(job.collectCash)} in cash from the customer.
              </Text>
            )}
          {next.needsOtp && (
            <View style={styles.otpBox}>
              <Text style={styles.itemsTitle}>Code from the customer</Text>
              <TextInput
                value={otp}
                onChangeText={(v) => setOtp(v.replace(/\D/g, "").slice(0, 6))}
                keyboardType="number-pad"
                autoComplete="one-time-code"
                placeholder="0000"
                placeholderTextColor={tw.gray300}
                accessibilityLabel="Code from the customer"
                style={[styles.otpInput, inputFont]}
              />
              {next.cash > 0 && (
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: cash }}
                  onPress={() => setCash((v) => !v)}
                  style={styles.cashRow}
                >
                  <View style={[styles.check, cash ? styles.checkOn : null]}>
                    {cash && <Text style={styles.checkMark}>✓</Text>}
                  </View>
                  <Text style={styles.cashLabel}>
                    I have collected {money(next.cash)} in cash
                  </Text>
                </Pressable>
              )}
            </View>
          )}
        </ScrollView>
        <View
          style={[
            styles.jobFoot,
            { paddingBottom: Math.max(insets.bottom, 20) },
          ]}
        >
          {Boolean(next.waitFor) && (
            <Text style={styles.waitFor}>{next.waitFor}</Text>
          )}
          <ActionSlider
            key={`${next.action}-${tries}`}
            label={next.label}
            color={SLIDER}
            successLabel="One moment"
            disabled={blocked}
            onConfirm={go}
          />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function Finished({ job, onClose }) {
  return (
    <Dialog visible onClose={onClose} style={styles.finished}>
      <CheckCircle2 size={64} color="#067647" style={{ alignSelf: "center" }} />
      <Text style={styles.finishedTitle}>
        {isReturn(job) ? "Return finished" : "Order delivered"}
      </Text>
      <Text style={styles.finishedSub}>{job.orderNumber}</Text>
      <Text style={styles.finishedMoney}>{money(job.earning)}</Text>
      <Text style={styles.finishedNote}>added to your earnings</Text>
      <Pressable onPress={onClose} style={styles.doneBtn}>
        <Text style={styles.doneText}>Done</Text>
      </Pressable>
    </Dialog>
  );
}

export default function GroceryJobs() {
  const { offers, active, openKey, finished, enabled } = useGroceryJobs();
  const { isOnline, isConnected, riderLocation, visibleOffer, refreshAcceptedOrders } = useDelivery();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const [later, setLater] = useState(() => new Set());

  useEffect(() => {
    groceryJobs.loadSettings();
    return () => groceryJobs.clear(); // signed out: the next rider starts empty
  }, []);

  // Offers and jobs: on start, on going online, every 45 s (15 s without the live connection)
  // and when the app comes back to the front.
  useEffect(() => {
    if (!enabled) return undefined;
    groceryJobs.load();
    const timer = setInterval(
      () => {
        if (AppState.currentState === "active") groceryJobs.load();
      },
      isConnected ? 45000 : 15000,
    );
    const sub = AppState.addEventListener(
      "change",
      (s) => s === "active" && groceryJobs.load(),
    );
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [enabled, isOnline, isConnected]);

  useEffect(
    () =>
      subscribeDeliveryEvents({
        grocery_offer: () => groceryJobs.load(),
        grocery_offer_closed: () => groceryJobs.load(),
        grocery_job_update: (msg) => {
          if (msg?.title) toast(msg.title, { description: msg.body });
          groceryJobs.load();
        },
        grocery_job_cancelled: (msg) => {
          toast.error(msg?.title || "The grocery order was cancelled", {
            description: msg?.body,
          });
          groceryJobs.load();
        },
      }),
    [],
  );

  // Food and grocery share one order limit: when a grocery job starts or ends, refresh the food
  // side's copy of the limit so food offers are not held back (or shown) on a stale count.
  const activeCount = active.length;
  const seenCount = useRef(null);
  useEffect(() => {
    if (seenCount.current !== null && seenCount.current !== activeCount) refreshAcceptedOrders?.()?.catch?.(() => {});
    seenCount.current = activeCount;
  }, [activeCount, refreshAcceptedOrders]);

  // The customer's map moves with the rider.
  const live = useRef({ riderLocation, active });
  useEffect(() => {
    live.current = { riderLocation, active };
  });
  useEffect(() => {
    if (!active.some((job) => !isReturn(job))) return undefined;
    const send = () => {
      const { riderLocation: at, active: jobs } = live.current;
      if (!at || at.lat == null || at.lng == null) return;
      jobs
        .filter((job) => !isReturn(job))
        .forEach((job) =>
          emitLocation({
            orderId: String(job.orderId),
            lat: at.lat,
            lng: at.lng,
            heading: at.heading || 0,
            status: job.status,
          }),
        );
    };
    send();
    const timer = setInterval(send, LOCATION_EVERY);
    return () => clearInterval(timer);
  }, [active]);

  const current = active.find((job) => jobKey(job) === openKey);
  const foodOffer = Boolean(visibleOffer);
  const offer =
    enabled && isOnline && !current && !finished && !foodOffer
      ? offers.find((job) => !later.has(jobKey(job)))
      : null;
  const offerKey = offer ? jobKey(offer) : "";
  const offerEndsAt = offer?.offerEndsAt;
  const ringOffer = useRef(null);
  useEffect(() => {
    ringOffer.current = offer;
  });

  // Ring while the offer is up, for the rest of its window. A food offer's ring wins.
  useEffect(() => {
    if (!offerKey) return undefined;
    const key = `grocery:${offerKey}`;
    const endsAt = offerEndsAt
      ? new Date(offerEndsAt).getTime()
      : Date.now() + OFFER_WINDOW_MS;
    const ring = () => {
      const left = endsAt - Date.now();
      // Native builds ring on the alarm stream with the "NEW GROCERY DELIVERY" card, as for food.
      const alert = ringOffer.current ? alertFieldsOf(ringOffer.current) : null;
      if (left > 1000 && !isRinging()) startRing(key, { maxMs: left, alert });
    };
    ring();
    const timer = setInterval(ring, RING_CHECK);
    return () => {
      clearInterval(timer);
      if (getRingingKey() === key) stopRing();
    };
  }, [offerKey, offerEndsAt]);

  if (!enabled) return null;
  const onFeed = pathname === "/";
  const lead = active[0];
  return (
    <>
      {onFeed && lead && !current && (
        <View
          pointerEvents="box-none"
          style={[styles.bannerLayer, { top: insets.top + 172 }]}
        >
          <Pressable
            accessibilityRole="button"
            onPress={() => groceryJobs.open(lead)}
            style={styles.banner}
          >
            <ShoppingBasket size={24} color="#17130B" />
            <View style={styles.flex}>
              <Text style={styles.bannerTitle}>
                {active.length > 1
                  ? `${active.length} grocery orders`
                  : lead.orderNumber}
              </Text>
              <Text style={styles.bannerSub} numberOfLines={1}>
                {nextStep(lead).side === "pickup"
                  ? lead.pickup?.name
                  : lead.drop?.name}
              </Text>
            </View>
            <ChevronRight size={20} color="#17130B" />
          </Pressable>
        </View>
      )}
      {current && (
        <JobScreen
          key={openKey}
          job={current}
          onClose={() => groceryJobs.open(null)}
        />
      )}
      {offer && (
        <OfferSheet
          key={offerKey}
          job={offer}
          waiting={offers.length}
          onLater={() => setLater((now) => new Set(now).add(offerKey))}
        />
      )}
      {finished && (
        <Finished job={finished} onClose={groceryJobs.closeFinished} />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  sheet: { padding: 0, overflow: "hidden" },
  offerHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#0B0B0B",
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  offerTitle: { fontSize: 18, fontWeight: "900", color: "#fff" },
  offerSub: { fontSize: 12, color: "rgba(255,255,255,0.7)" },
  headBtn: {
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.1)",
    padding: 8,
  },
  offerBody: { flexGrow: 0 },
  offerFoot: { gap: 8, paddingHorizontal: 20 },
  passBtn: { paddingVertical: 8, alignItems: "center" },
  passText: { fontSize: 14, fontWeight: "700", color: tw.gray500 },
  screen: { flex: 1, backgroundColor: "#fff" },
  jobHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#0B0B0B",
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  jobTitle: { fontSize: 16, fontWeight: "900", color: "#fff" },
  jobBody: { padding: 16, gap: 12 },
  note: {
    borderRadius: 12,
    backgroundColor: p.amber50,
    padding: 12,
    fontSize: 14,
    color: p.amber900,
  },
  items: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: tw.gray100,
    padding: 16,
    gap: 8,
  },
  itemsTitle: { fontSize: 14, fontWeight: "900", color: tw.gray950 },
  itemRow: { flexDirection: "row", gap: 12 },
  itemQty: { width: 36, fontWeight: "700", color: gold[600] },
  otpBox: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: gold[300],
    backgroundColor: gold[50],
    padding: 16,
    gap: 8,
  },
  otpInput: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: gold[400],
    backgroundColor: "#fff",
    paddingVertical: 12,
    textAlign: "center",
    fontSize: 24,
    letterSpacing: 10,
    color: tw.gray950,
  },
  cashRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 4,
  },
  check: {
    height: 22,
    width: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: gold[600],
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#fff",
  },
  checkOn: { backgroundColor: gold[600] },
  checkMark: { color: "#fff", fontSize: 13, fontWeight: "900" },
  cashLabel: { flex: 1, fontSize: 14, fontWeight: "700", color: tw.gray950 },
  jobFoot: { padding: 16 },
  waitFor: {
    marginBottom: 8,
    textAlign: "center",
    fontSize: 14,
    fontWeight: "600",
    color: p.amber700,
  },
  finished: { alignItems: "stretch", padding: 28 },
  finishedTitle: {
    marginTop: 16,
    textAlign: "center",
    fontSize: 20,
    fontWeight: "900",
    color: tw.gray950,
  },
  finishedSub: { textAlign: "center", fontSize: 14, color: tw.gray500 },
  finishedMoney: {
    marginTop: 16,
    textAlign: "center",
    fontSize: 30,
    fontWeight: "900",
    color: "#067647",
  },
  finishedNote: {
    textAlign: "center",
    fontSize: 12,
    fontWeight: "600",
    color: tw.gray400,
  },
  doneBtn: {
    marginTop: 24,
    borderRadius: 12,
    backgroundColor: tw.gray950,
    paddingVertical: 14,
    alignItems: "center",
  },
  doneText: { fontSize: 14, fontWeight: "700", color: "#fff" },
  bannerLayer: { position: "absolute", left: 16, right: 16, zIndex: 20 },
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 16,
    backgroundColor: gold[400],
    paddingHorizontal: 16,
    paddingVertical: 12,
    elevation: 8,
    shadowColor: "#000",
    shadowOpacity: 0.2,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  bannerTitle: { fontSize: 14, fontWeight: "900", color: "#17130B" },
  bannerSub: { fontSize: 12, fontWeight: "600", color: "#17130B" },
});
