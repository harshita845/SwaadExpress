import LoginScreen from "../screens/auth/LoginScreen";
import { withFontScope } from "../components/ui/Text";

// auth/SignIn.jsx: the page root carries font-['Poppins'], which deliveryTheme.css remaps to Nunito Sans.
export default withFontScope(LoginScreen, "nunito");
