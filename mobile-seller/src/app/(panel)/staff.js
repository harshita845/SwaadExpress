import Allowed from "../../components/Allowed";
import Screen from "../../screens/Staff";

export default function Route() {
  return <Allowed to="staff"><Screen /></Allowed>;
}
