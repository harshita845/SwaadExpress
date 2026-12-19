import Allowed from "../../components/Allowed";
import Screen from "../../screens/Orders";

export default function Route() {
  return <Allowed to="returns"><Screen returns /></Allowed>;
}
