import ProfileScreen from "../../../screens/profile/ProfileScreen";
import { withFontScope } from "../../../components/ui/Text";

// ProfileV2: the page root carries font-poppins, which deliveryTheme.css remaps to Nunito Sans.
export default withFontScope(ProfileScreen, "nunito");
