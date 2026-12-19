import Allowed from "../../../../components/Allowed";
import Screen from "../../../../screens/ProductEdit";

export default function Route() {
  return <Allowed any={["products"]}><Screen /></Allowed>;
}
