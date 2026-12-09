import PocketBalanceScreen from "../../../screens/pocket/PocketBalanceScreen";
import { withFontScope } from "../../../components/ui/Text";

// pocket/PocketBalanceV2: the page root carries font-poppins, which deliveryTheme.css remaps to Nunito Sans.
export default withFontScope(PocketBalanceScreen, "nunito");
