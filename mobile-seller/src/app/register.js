import { Redirect } from "expo-router";
import Register from "../screens/auth/Register";
import { useSession } from "../session";

export default function RegisterRoute() {
  const { status } = useSession();
  if (status === "in") return <Redirect href="/" />;
  return <Register />;
}
