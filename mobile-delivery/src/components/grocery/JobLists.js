// Grocery cards for the Orders tab (web Frontend/src/modules/Grocery/delivery/JobLists.jsx).
import { CheckCircle2, X } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { dvCard } from "../pocket/common";
import Text from "../ui/Text";
import { toast } from "../ui/Toast";
import { gold, tw } from "../../theme/tokens";
import { JobInfo } from "./parts";
import { groceryJobs } from "./store";

const STEP = {
  accepted: "Shop is packing",
  packed: "Ready to pick up",
  out_for_delivery: "Out for delivery",
  pickup_assigned: "Collect from customer",
  picked_up: "Take to the shop",
};

export function GroceryOfferCard({ job, canAccept }) {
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
  const enabled = canAccept && !busy;
  return (
    <View style={[styles.card, dvCard, { borderColor: gold[300] }]}>
      <JobInfo job={job} />
      <View style={styles.actions}>
        <Pressable
          onPress={() => groceryJobs.pass(job)}
          style={({ pressed }) => [styles.passBtn, pressed && { opacity: 0.8 }]}
        >
          <X size={16} color={tw.gray700} />
          <Text style={styles.passText}>Pass</Text>
        </Pressable>
        <Pressable
          disabled={!enabled}
          onPress={take}
          style={({ pressed }) => [
            styles.acceptBtn,
            { backgroundColor: enabled ? tw.gray950 : tw.gray300 },
            pressed && { opacity: 0.85 },
          ]}
        >
          <CheckCircle2 size={16} color="#ffffff" />
          <Text style={styles.acceptText}>
            {canAccept ? "Accept" : "Limit reached"}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

export function GroceryActiveCard({ job }) {
  return (
    <View style={[styles.card, dvCard, { borderColor: "#bbf7d0" }]}>
      <JobInfo job={job} />
      <Pressable
        onPress={() => groceryJobs.open(job)}
        style={({ pressed }) => [styles.openBtn, pressed && { opacity: 0.85 }]}
      >
        <Text style={styles.acceptText}>
          {STEP[job.status] || String(job.status || "").replaceAll("_", " ")}
        </Text>
        <Text style={styles.acceptText}>Open →</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    borderWidth: 1,
    backgroundColor: "#ffffff",
    padding: 16,
  },
  actions: { marginTop: 16, flexDirection: "row", gap: 12 },
  passBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: tw.gray300,
    paddingVertical: 12,
  },
  passText: { fontSize: 14, fontWeight: "700", color: tw.gray700 },
  acceptBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 14,
    paddingVertical: 12,
  },
  acceptText: { fontSize: 14, fontWeight: "700", color: "#ffffff" },
  openBtn: {
    marginTop: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: 12,
    backgroundColor: tw.gray950,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
});
