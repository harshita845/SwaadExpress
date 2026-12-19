import Gate from "../../../../pos/Gate";
import { Purchases } from "../../../../pos/Purchases";

export default function Route() {
  return <Gate page="purchases"><Purchases /></Gate>;
}
