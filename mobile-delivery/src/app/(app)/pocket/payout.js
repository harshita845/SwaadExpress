import PayoutScreen from "../../../screens/pocket/PayoutScreen";
import { withFontScope } from "../../../components/ui/Text";

// pocket/PayoutV2: the page root carries font-poppins, which deliveryTheme.css remaps to Nunito Sans.
export default withFontScope(PayoutScreen, "nunito");
