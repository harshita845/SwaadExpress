import CreateSupportTicketScreen from "../../../../screens/help/CreateSupportTicketScreen";
import { withFontScope } from "../../../../components/ui/Text";

// help/CreateSupportTicketV2: the page root carries font-poppins, which deliveryTheme.css remaps to Nunito Sans.
export default withFontScope(CreateSupportTicketScreen, "nunito");
