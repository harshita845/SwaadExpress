// Grocery/shared/Period.jsx
import { dayKey, daysAgo } from "../lib/format";
import { Field } from "../ui";
import { DateInput, Select } from "../ui/inputs";

const PERIODS = { today: ["Today", 0, 0], yesterday: ["Yesterday", 1, 1], 7: ["Last 7 days", 6, 0], 30: ["Last 30 days", 29, 0], 90: ["Last 90 days", 89, 0] };

/** Period, From and To. `onChange` gets { from, to } or the one that changed. */
export default function Period({ from, to, onChange }) {
  const period = Object.keys(PERIODS).find((key) => from === daysAgo(PERIODS[key][1]) && to === daysAgo(PERIODS[key][2])) || "";
  return (
    <>
      <Field label="Period" style={{ width: 176 }}>
        <Select accessibilityLabel="Period" value={period} onChange={(key) => PERIODS[key] && onChange({ from: daysAgo(PERIODS[key][1]), to: daysAgo(PERIODS[key][2]) })} options={[["", "Chosen dates"], ...Object.entries(PERIODS).map(([k, [label]]) => [k, label])]} />
      </Field>
      <Field label="From" style={{ width: 144 }}><DateInput accessibilityLabel="From" required value={from} max={to} onChange={(value) => value && onChange({ from: value })} /></Field>
      <Field label="To" style={{ width: 144 }}><DateInput accessibilityLabel="To" required value={to} min={from} max={dayKey()} onChange={(value) => value && onChange({ to: value })} /></Field>
    </>
  );
}
