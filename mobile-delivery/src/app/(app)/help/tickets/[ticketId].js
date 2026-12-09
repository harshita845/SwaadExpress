import ViewSupportTicketScreen from "../../../../screens/help/ViewSupportTicketScreen";
import { withFontScope } from "../../../../components/ui/Text";

// help/ViewSupportTicketV2: the page root carries font-poppins, which deliveryTheme.css remaps to Nunito Sans.
export default withFontScope(ViewSupportTicketScreen, "nunito");
