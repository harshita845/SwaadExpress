import ProfileDetailsScreen from "../../../screens/profile/ProfileDetailsScreen";
import { withFontScope } from "../../../components/ui/Text";

// profile/ProfileDetailsV2: the page root carries font-poppins, which deliveryTheme.css remaps to Nunito Sans.
export default withFontScope(ProfileDetailsScreen, "nunito");
