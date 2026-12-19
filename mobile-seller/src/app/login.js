import { Redirect } from "expo-router";
import Login from "../screens/auth/Login";
import { useSession } from "../session";

export default function LoginRoute() {
  const { status } = useSession();
  if (status === "in") return <Redirect href="/" />;
  return <Login />;
}
