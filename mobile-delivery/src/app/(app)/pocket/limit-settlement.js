import LimitSettlementScreen from "../../../screens/pocket/LimitSettlementScreen";
import { withFontScope } from "../../../components/ui/Text";

// pocket/LimitSettlementV2: the page root carries font-poppins, which deliveryTheme.css remaps to Nunito Sans.
export default withFontScope(LimitSettlementScreen, "nunito");
