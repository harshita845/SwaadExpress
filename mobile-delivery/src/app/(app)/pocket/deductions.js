import DeductionsScreen from "../../../screens/pocket/DeductionsScreen";
import { withFontScope } from "../../../components/ui/Text";

// pocket/DeductionStatementV2: the page root carries font-poppins, which deliveryTheme.css remaps to Nunito Sans.
export default withFontScope(DeductionsScreen, "nunito");
