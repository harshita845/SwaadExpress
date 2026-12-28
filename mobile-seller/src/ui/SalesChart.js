// Grocery/shared/SalesChart.jsx: sales per day as bars. recharts is web-only, so the bars are SVG;
// tapping a bar shows the same note the web shows on hover.
import { useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import Svg, { Line, Path, Rect, Text as SvgText } from "react-native-svg";
import { count, dayKey, money, shortDay } from "../lib/format";
import { Empty, Text } from "./index";
import { colors, fonts, shadowLg, slate } from "./theme";

/** Days without a sale are missing from the reports; the chart needs them as zero. */
function everyDay(days, from, to) {
  const byDate = new Map(days.map((d) => [d.date, d]));
  const rows = [];
  for (let at = new Date(from).getTime(); at <= new Date(to).getTime(); at += 24 * 60 * 60 * 1000) {
    const date = dayKey(at);
    rows.push({ date, sales: 0, ...byDate.get(date) });
  }
  return rows;
}

const HEIGHT = 256;
const LEFT = 64;
const TOP = 8;
const BOTTOM = 24;
const AXIS = "#6B6152";

/** Four equal steps for the y axis, rounded up as recharts does: a step of 285 becomes 300. */
function ticks(top) {
  const raw = top / 4;
  const digits = Math.floor(Math.log10(raw)) + 1;
  const unit = (digits === 1 ? 0.1 : 0.05) * 10 ** digits;
  const step = top > 0 ? Number((Math.ceil(Number((raw / unit).toFixed(6))) * unit).toFixed(6)) : 1;
  return [0, 1, 2, 3, 4].map((i) => i * step);
}

/** A bar with its top corners rounded by 4. */
const barPath = (x, y, w, h) => {
  const r = Math.min(4, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
};

/** Each day is { date, sales, orders } or { date, sales, bills }; `unit` says which. */
export default function SalesChart({ days, from, to, unit = "order", empty = "No delivered orders in these days" }) {
  const rows = useMemo(() => everyDay(days, from, to), [days, from, to]);
  const [width, setWidth] = useState(0);
  const [picked, setPicked] = useState(-1);
  if (!days.length) return <Empty title={empty} />;

  const scale = ticks(Math.max(...rows.map((r) => r.sales)));
  const top = scale[scale.length - 1] || 1;
  const plotW = Math.max(0, width - LEFT - 8);
  const plotH = HEIGHT - TOP - BOTTOM;
  const slot = rows.length ? plotW / rows.length : 0;
  const barW = Math.max(1, Math.min(24, slot - 2));
  const y = (v) => TOP + plotH - (v / top) * plotH;
  // Day labels at least 24 apart after the label's own width, as minTickGap does.
  const every = Math.max(1, Math.ceil(60 / Math.max(slot, 1)));
  const day = picked >= 0 ? rows[picked] : null;
  const number = day ? day[`${unit}s`] || 0 : 0;
  const total = money(days.reduce((sum, d) => sum + d.sales, 0));

  return (
    <View style={{ height: HEIGHT }} accessible accessibilityRole="image" accessibilityLabel={`Sales per day, ${total} in total`} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width ? (
        <Svg width={width} height={HEIGHT}>
          {scale.map((t) => (
            <Line key={t} x1={LEFT} x2={width - 8} y1={y(t)} y2={y(t)} stroke="#ECE5D3" strokeWidth={1} />
          ))}
          {scale.map((t) => (
            <SvgText key={`l${t}`} x={LEFT - 6} y={y(t) + 4} fontFamily={fonts[400]} fontSize={11} fill={AXIS} textAnchor="end">{`₹${count(t)}`}</SvgText>
          ))}
          {picked >= 0 ? <Rect x={LEFT + picked * slot} y={TOP} width={slot} height={plotH} fill="#F6EDCF" opacity={0.6} /> : null}
          {rows.map((r, i) => {
            const h = (r.sales / top) * plotH;
            return h > 0 ? <Path key={r.date} d={barPath(LEFT + i * slot + (slot - barW) / 2, y(r.sales), barW, h)} fill="#A67C1A" /> : null;
          })}
          {rows.map((r, i) => (i % every === 0 ? (
            <SvgText key={`d${r.date}`} x={LEFT + i * slot + slot / 2} y={HEIGHT - 6} fontFamily={fonts[400]} fontSize={11} fill={AXIS} textAnchor="middle">{shortDay(r.date)}</SvgText>
          ) : null))}
        </Svg>
      ) : null}
      {/* Tap areas over the whole height of each day, bigger than the bars */}
      <View style={{ position: "absolute", left: LEFT, top: TOP, height: plotH, right: 8, flexDirection: "row" }}>
        {rows.map((r, i) => (
          <Pressable key={r.date} style={{ flex: 1 }} onPress={() => setPicked(picked === i ? -1 : i)} accessibilityLabel={`${shortDay(r.date)}, ${money(r.sales)}`} />
        ))}
      </View>
      {day ? (
        <View pointerEvents="none" style={[{ position: "absolute", top: 8, borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: "#FFFFFF", paddingHorizontal: 12, paddingVertical: 8 }, picked > rows.length / 2 ? { left: LEFT + 4 } : { right: 12 }, shadowLg]}>
          <Text size={12} weight={600}>{shortDay(day.date)}</Text>
          <Text size={12} color={slate[700]}>{money(day.sales)} in {count(number)} {unit}{number === 1 ? "" : "s"}</Text>
        </View>
      ) : null}
    </View>
  );
}
