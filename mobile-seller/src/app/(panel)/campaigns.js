import Allowed from "../../components/Allowed";
import Screen from "../../screens/Campaigns";

export default function Route() {
  return <Allowed to="campaigns"><Screen /></Allowed>;
}
