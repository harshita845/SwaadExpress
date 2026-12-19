import Gate from "../../../../pos/Gate";
import { BillDetail } from "../../../../pos/Bills";

export default function Route() {
  return <Gate page="bills"><BillDetail /></Gate>;
}
