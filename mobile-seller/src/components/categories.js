// Grocery/shared/categories.jsx
import { Select } from "../ui/inputs";

/** The category tree as one list: [{ _id, name, type, level, path }]. */
export const flatten = (tree, level = 0, path = "") => tree.flatMap((c) => [
  { ...c, level, path: path ? `${path} / ${c.name}` : c.name },
  ...flatten(c.children || [], level + 1, path ? `${path} / ${c.name}` : c.name),
]);

export function CategorySelect({ value, onChange, list, types, emptyLabel = "All categories", ...props }) {
  const rows = types ? list.filter((c) => types.includes(c.type)) : list;
  return <Select accessibilityLabel="Category" {...props} value={value} onChange={onChange} options={[["", emptyLabel], ...rows.map((c) => [c._id, types?.length === 1 ? c.path : `${"    ".repeat(c.level)}${c.name}`])]} />;
}
