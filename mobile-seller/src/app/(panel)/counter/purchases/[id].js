import Gate from "../../../../pos/Gate";
import { PurchaseEdit } from "../../../../pos/Purchases";

export default function Route() {
  return <Gate page="purchases"><PurchaseEdit /></Gate>;
}
