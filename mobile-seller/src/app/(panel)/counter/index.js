import { Redirect } from "expo-router";
import { openPages } from "../../../pos/CounterNav";
import { useSession } from "../../../session";

/** The counter opens on the first page this person may use. */
export default function CounterHome() {
  const { can } = useSession();
  const first = openPages(can)[0];
  return first ? <Redirect href={`/counter/${first[0]}`} /> : null;
}
