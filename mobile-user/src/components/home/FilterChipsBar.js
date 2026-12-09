// Home.jsx filter chip row (web L2357-2420): FILTERS opens the sheet; the quick chips
// toggle a filter and refetch straight away.
import { LinearGradient } from "expo-linear-gradient";
import { MapPin, SlidersHorizontal } from "lucide-react-native";
import { memo } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useTheme } from "../../theme/ThemeContext";
import { tw } from "../../theme/tokens";
import { ScalePressable, Text } from "../ui";

export const QUICK_FILTERS = [
  { id: "delivery-under-30", label: "Under 30 mins" },
  { id: "delivery-under-45", label: "Under 45 mins" },
  { id: "distance-under-1km", label: "Under 1km", icon: MapPin },
  { id: "distance-under-2km", label: "Under 2km", icon: MapPin },
];

function FilterChipsBar({ activeFilters, onOpenFilters, onToggleQuickFilter }) {
  const { isDark } = useTheme();
  return (
    <View
      style={[
        styles.bar,
        {
          backgroundColor: isDark ? "rgba(10,10,10,0.95)" : "rgba(250,248,243,0.95)",
          borderBottomColor: isDark ? "rgba(255,255,255,0.05)" : "#ECE5D3",
        },
      ]}
    >
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        <ScalePressable
          scaleTo={0.95}
          onPress={onOpenFilters}
          style={[styles.chip, styles.filtersChip, { backgroundColor: isDark ? "#1a1a1a" : "#ffffff" }]}
        >
          <SlidersHorizontal size={16} color="#8C6914" />
          <Text style={styles.filtersText}>FILTERS</Text>
        </ScalePressable>
        {QUICK_FILTERS.map((filter) => {
          const Icon = filter.icon;
          const isActive = activeFilters.has(filter.id);
          const fg = isActive ? "#0B0B0B" : isDark ? tw.gray300 : "#17130B";
          const content = (
            <>
              {Icon ? <Icon size={14} color={fg} fill={isActive ? "#0B0B0B" : "none"} /> : null}
              <Text style={[styles.chipText, { color: fg }]}>{filter.label}</Text>
            </>
          );
          return (
            <ScalePressable
              key={filter.id}
              scaleTo={0.95}
              onPress={() => onToggleQuickFilter(filter.id)}
              style={[
                styles.chip,
                isActive
                  ? styles.activeChip
                  : {
                      backgroundColor: isDark ? "#1a1a1a" : "#ffffff",
                      borderColor: isDark ? tw.gray800 : "#E6DEC8",
                      borderWidth: 1.5,
                    },
              ]}
            >
              {isActive ? (
                <LinearGradient
                  colors={["#F3D27A", "#B8902A"]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.activeFill}
                >
                  {content}
                </LinearGradient>
              ) : (
                content
              )}
            </ScalePressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

export default memo(FilterChipsBar);

const styles = StyleSheet.create({
  bar: { borderBottomWidth: 1 },
  // Web: px-4 inside a -mx-4 strip, so the chips start at the screen edge.
  row: { paddingVertical: 10, gap: 8, alignItems: "center" },
  chip: {
    height: 40,
    paddingHorizontal: 16,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    overflow: "hidden",
  },
  filtersChip: {
    gap: 6,
    borderWidth: 1.5,
    borderColor: "#D4AF37",
    boxShadow: "0px 8px 18px -14px rgba(140,105,20,0.6)",
  },
  activeChip: {
    paddingHorizontal: 0,
    borderWidth: 1,
    borderColor: "#B8902A",
    boxShadow: "0px 10px 20px -12px rgba(140,105,20,0.9)",
  },
  activeFill: { flex: 1, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, alignSelf: "stretch" },
  filtersText: { fontSize: 12, fontWeight: "700", letterSpacing: -0.3, color: "#8C6914" },
  chipText: { fontSize: 12, fontWeight: "700", letterSpacing: -0.3 },
});
