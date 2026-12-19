import Gate from "../../../../pos/Gate";
import { PartyDetail } from "../../../../pos/Parties";

export default function Route() {
  return <Gate page="suppliers"><PartyDetail kind="supplier" /></Gate>;
}
