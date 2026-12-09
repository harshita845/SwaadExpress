import HistoryScreen from "../../../screens/orders/HistoryScreen";
import { withFontScope } from "../../../components/ui/Text";

// HistoryV2: the page root carries font-poppins, which deliveryTheme.css remaps to Nunito Sans.
export default withFontScope(HistoryScreen, "nunito");
