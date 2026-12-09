import PocketScreen from "../../../screens/pocket/PocketScreen";
import { withFontScope } from "../../../components/ui/Text";

// PocketV2: the page root carries font-poppins, which deliveryTheme.css remaps to Nunito Sans.
export default withFontScope(PocketScreen, "nunito");
