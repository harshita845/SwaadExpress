import SupportTicketsScreen from "../../../../screens/help/SupportTicketsScreen";
import { withFontScope } from "../../../../components/ui/Text";

// help/SupportTicketsV2: the page root carries font-poppins, which deliveryTheme.css remaps to Nunito Sans.
export default withFontScope(SupportTicketsScreen, "nunito");
