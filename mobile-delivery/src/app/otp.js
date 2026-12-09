import OtpScreen from "../screens/auth/OtpScreen";
import { withFontScope } from "../components/ui/Text";

// auth/OTP.jsx: the page root carries font-['Poppins'], which deliveryTheme.css remaps to Nunito Sans.
export default withFontScope(OtpScreen, "nunito");
