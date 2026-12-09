import CashLimitScreen from "../../../screens/pocket/CashLimitScreen";
import { withFontScope } from "../../../components/ui/Text";

// pocket/CashLimitInfoV2: the page root carries font-poppins, which deliveryTheme.css remaps to Nunito Sans.
export default withFontScope(CashLimitScreen, "nunito");
