// Grocery home (web: Grocery/user/pages/HomePage.jsx). The admin decides what is on it.
import { router } from "expo-router";
import { Clock, LayoutGrid, MapPinOff, Store, Truck } from "lucide-react-native";
import { useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import Screen from "../../components/ui/Screen";
import Text from "../../components/ui/Text";
import { groceryPublic } from "../../api/grocery";
import { GroceryOff, HomeTop, useGroceryOff } from "../../components/grocery/frame";
import { money } from "../../components/grocery/format";
import { useQuery } from "../../components/grocery/hooks";
import Section from "../../components/grocery/HomeSections";
import { useStore } from "../../components/grocery/store";
import { Chip, Empty, GButton, GridSkeleton, Loaded, Skeleton, usePalette } from "../../components/grocery/ui";

function DeliveryNotes({ settings }) {
  const p = usePalette();
  const notes = [
    [Clock, settings?.etaLabel && `Delivery in ${settings.etaLabel}`],
    [Truck, settings?.freeDeliveryAbove > 0 && `Free delivery above ${money(settings.freeDeliveryAbove)}`],
  ].filter(([, text]) => text);
  if (!notes.length) return null;
  return (
    <View style={styles.notes}>
      {notes.map(([Icon, text]) => (
        <View key={text} style={[styles.note, { backgroundColor: p.card, borderColor: p.isDark ? p.border : "#E6D39B" }]}>
          <Icon size={14} strokeWidth={2.6} color={p.gold} />
          <Text style={{ fontSize: 12, fontWeight: "800", color: p.gold }}>{text}</Text>
        </View>
      ))}
    </View>
  );
}

export default function GroceryHomeScreen() {
  const p = usePalette();
  const { place, settings, activeStore } = useStore();
  const off = useGroceryOff();
  const [headerId, setHeaderId] = useState("");
  const query = useQuery(
    () => groceryPublic.get("/home", { ...place, headerId, sellerId: activeStore?.sellerId }),
    [place, headerId, activeStore?.sellerId],
    { every: 60000, cacheKey: `grocery:home:${place?.lat ?? ""},${place?.lng ?? ""},${headerId},${activeStore?.sellerId || ""}` },
  ); // a change by the admin shows within a minute

  return (
    <Screen edges={[]} background={p.page} statusBarStyle="light">
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: 24 }}
        refreshControl={<RefreshControl refreshing={false} onRefresh={query.reload} tintColor={p.gold} colors={["#8C6914"]} />}
      >
        <HomeTop off={off} />
        <View style={{ paddingHorizontal: 16, paddingTop: 12 }}>
          {off ? (
            <GroceryOff />
          ) : (
            <Loaded
              query={query}
              skeleton={
                <View style={{ gap: 20 }}>
                  <Skeleton style={{ height: 44 }} />
                  <Skeleton style={{ height: 176 }} />
                  <GridSkeleton />
                </View>
              }
            >
              {({ serviceable, headers, sections }) =>
                serviceable ? (
                  <View style={{ gap: 20 }}>
                    <DeliveryNotes settings={settings} />
                    {headers.length > 1 ? (
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, marginTop: -4 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
                        {[{ _id: "", name: "All" }, ...headers].map((h) => (
                          <Chip key={h._id} on={headerId === h._id} onPress={() => setHeaderId(h._id)}>
                            {h.name}
                          </Chip>
                        ))}
                      </ScrollView>
                    ) : null}
                    <View style={{ gap: 20, opacity: query.loading ? 0.5 : 1 }}>
                      {sections.map((s) => (
                        <Section key={`${headerId}${s._id}`} section={s} reload={query.reload} />
                      ))}
                      {!sections.length ? (
                        <Empty icon={LayoutGrid} title="Look through the categories" text="Everything shops near you sell is there.">
                          <GButton title="See categories" onPress={() => router.navigate("/grocery/categories")} />
                        </Empty>
                      ) : null}
                    </View>
                  </View>
                ) : (
                  <Empty
                    icon={place ? MapPinOff : Store}
                    title={place ? "No grocery shops here yet" : "No grocery shops are open right now"}
                    text={place ? "No open shop delivers to this place right now. Try another address, or check again later." : "Please check again a little later."}
                  >
                    <GButton title="Change address" onPress={() => router.push({ pathname: "/address-selector", params: { backTo: "/grocery" } })} />
                    <GButton title="Order food" tone="line" onPress={() => router.navigate("/")} />
                  </Empty>
                )
              }
            </Loaded>
          )}
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  notes: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  note: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 999, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 6, boxShadow: "0px 1px 3px rgba(0,0,0,0.1), 0px 1px 2px -1px rgba(0,0,0,0.1)" },
});
