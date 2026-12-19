// A counter page this person may not use goes to the first one they may (the web's catch-all route).
import { Redirect } from "expo-router";
import { useSession } from "../session";
import { openPages } from "./CounterNav";

export default function Gate({ page, children }) {
  const { can } = useSession();
  const open = openPages(can);
  if (open.some(([name]) => name === page)) return children;
  return open.length ? <Redirect href={`/counter/${open[0][0]}`} /> : null;
}
