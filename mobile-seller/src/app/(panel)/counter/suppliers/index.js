import Gate from "../../../../pos/Gate";
import { Parties } from "../../../../pos/Parties";

export default function Route() {
  return <Gate page="suppliers"><Parties key="supplier" kind="supplier" /></Gate>;
}
