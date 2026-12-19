import Allowed from "../../../components/Allowed";
import Screen from "../../../screens/OrderDetail";

export default function Route() {
  return <Allowed to="orders"><Screen /></Allowed>;
}
