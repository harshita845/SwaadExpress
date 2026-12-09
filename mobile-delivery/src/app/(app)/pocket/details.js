import PocketDetailsScreen from "../../../screens/pocket/PocketDetailsScreen";
import { withFontScope } from "../../../components/ui/Text";

// pocket/PocketDetailsV2: the page root carries font-poppins, which deliveryTheme.css remaps to Nunito Sans.
export default withFontScope(PocketDetailsScreen, "nunito");
