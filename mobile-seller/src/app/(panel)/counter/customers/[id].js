import Gate from "../../../../pos/Gate";
import { PartyDetail } from "../../../../pos/Parties";

export default function Route() {
  return <Gate page="customers"><PartyDetail kind="customer" /></Gate>;
}
