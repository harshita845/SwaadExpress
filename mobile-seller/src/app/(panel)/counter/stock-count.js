import Gate from "../../../pos/Gate";
import StockCount from "../../../pos/StockCount";

export default function Route() {
  return <Gate page="stock-count"><StockCount /></Gate>;
}
