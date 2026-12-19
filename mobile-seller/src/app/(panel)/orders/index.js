import Allowed from "../../../components/Allowed";
import Screen from "../../../screens/Orders";

export default function Route() {
  return <Allowed to="orders"><Screen /></Allowed>;
}
