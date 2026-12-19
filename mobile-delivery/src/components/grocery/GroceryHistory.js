// Finished grocery jobs for the period chosen on Trip History
// (web Frontend/src/modules/Grocery/delivery/GroceryHistory.jsx).
import dayjs from "dayjs";
import { Clock } from "lucide-react-native";
import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { groceryApi } from "../../api/grocery";
import Spinner from "../content/Spinner";
import { dvCard } from "../pocket/common";
import Text from "../ui/Text";
import { gold, tw } from "../../theme/tokens";
import { money } from "./store";

const DAYS = { daily: 1, weekly: 7, monthly: 30 };
const IST_MS = 5.5 * 60 * 60 * 1000;
const dayKey = (ms) => new Date(ms + IST_MS).toISOString().slice(0, 10);

function Figure({ label, value }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={styles.figureLabel}>{label}</Text>
      <Text style={styles.figureValue}>{value}</Text>
    </View>
  );
}

export default function GroceryHistory({ period, date, bottomInset = 0 }) {
  const to = dayKey(date.getTime());
  const from = dayKey(
    date.getTime() - ((DAYS[period] || 1) - 1) * 24 * 60 * 60 * 1000,
  );
  const [state, setState] = useState({ loading: true, error: "", data: null });

  useEffect(() => {
    let alive = true;
    Promise.all([
      groceryApi.earnings({ from, to }),
      groceryApi.history({ from, to, limit: 100 }),
    ])
      .then(
        ([earned, jobs]) =>
          alive &&
          setState({
            loading: false,
            error: "",
            data: { earned: earned || {}, jobs: jobs?.items || [] },
          }),
      )
      .catch(
        (err) =>
          alive &&
          setState((s) => ({
            ...s,
            loading: false,
            error: err?.message || "Could not load grocery trips",
          })),
      );
    return () => {
      alive = false;
    };
  }, [from, to]);

  if (state.loading && !state.data) {
    return (
      <View style={styles.center}>
        <Spinner size={32} color={gold[600]} />
      </View>
    );
  }
  if (state.error) return <Text style={styles.error}>{state.error}</Text>;
  const { earned, jobs } = state.data;
  return (
    <ScrollView
      contentContainerStyle={[styles.list, { paddingBottom: 40 + bottomInset }]}
    >
      <View style={styles.summary}>
        <Figure label="Earned" value={money(earned.earned)} />
        <Figure label="Tips" value={money(earned.tips)} />
        <Figure label="Cash taken" value={money(earned.cashCollected)} />
      </View>
      {jobs.length ? (
        jobs.map((job) => {
          const cancelled = job.status === "cancelled";
          return (
            <View
              key={`${job.kind}:${job.orderId}`}
              style={[styles.card, dvCard]}
            >
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.number}>{job.orderNumber}</Text>
                <Text style={styles.route} numberOfLines={1}>
                  {[job.shopName, job.area].filter(Boolean).join(" to ")}
                </Text>
                <Text style={styles.when}>
                  {job.at ? dayjs(job.at).format("D MMM YYYY, h:mm A") : "-"}
                </Text>
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <Text style={styles.number}>{money(job.earning)}</Text>
                <Text
                  style={[
                    styles.status,
                    { color: cancelled ? tw.red500 : "#067647" },
                  ]}
                >
                  {job.kind === "return"
                    ? "Return"
                    : cancelled
                      ? "Cancelled"
                      : "Delivered"}
                </Text>
                {job.cash > 0 && (
                  <Text style={styles.when}>Cash {money(job.cash)}</Text>
                )}
              </View>
            </View>
          );
        })
      ) : (
        <View style={styles.center}>
          <Clock size={48} color={tw.gray200} style={{ marginBottom: 12 }} />
          <Text style={styles.empty}>No grocery trips in this period</Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: 16, paddingTop: 8, gap: 16 },
  summary: {
    flexDirection: "row",
    gap: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: gold[200],
    backgroundColor: gold[50],
    padding: 20,
  },
  figureLabel: {
    marginBottom: 4,
    fontSize: 11,
    fontWeight: "700",
    color: gold[600],
  },
  figureValue: { fontSize: 20, fontWeight: "700", color: tw.gray950 },
  card: {
    flexDirection: "row",
    gap: 12,
    borderRadius: 16,
    borderWidth: 1,
    backgroundColor: "#fff",
    padding: 20,
  },
  number: { fontSize: 16, fontWeight: "700", color: tw.gray950 },
  route: { fontSize: 14, color: tw.gray500 },
  when: { fontSize: 12, color: tw.gray400 },
  status: { fontSize: 12, fontWeight: "700" },
  center: { alignItems: "center", paddingVertical: 80 },
  empty: { fontSize: 14, fontWeight: "700", color: tw.gray400 },
  error: {
    paddingVertical: 80,
    textAlign: "center",
    fontSize: 14,
    fontWeight: "600",
    color: tw.red600,
  },
});
