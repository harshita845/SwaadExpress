import Gate from "../../../../pos/Gate";
import { Parties } from "../../../../pos/Parties";

export default function Route() {
  return <Gate page="customers"><Parties key="customer" kind="customer" /></Gate>;
}
