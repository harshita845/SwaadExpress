// Root: fonts, the session, the error boundary, the toasts and the taps on notifications.
import { Outfit_900Black } from "@expo-google-fonts/outfit";
import { Poppins_400Regular, Poppins_500Medium, Poppins_600SemiBold, Poppins_700Bold, Poppins_800ExtraBold, Poppins_900Black, useFonts } from "@expo-google-fonts/poppins";
import { router, Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { configureNotificationHandler, onNotificationTap } from "../lib/push";
import { SessionProvider, useSession } from "../session";
import ErrorBoundary from "../ui/ErrorBoundary";
import { colors } from "../ui/theme";
import { ToastHost } from "../ui/Toast";

SplashScreen.preventAutoHideAsync();
configureNotificationHandler();

function Root() {
  const { status } = useSession();
  const ready = status !== "start" && status !== "loading";
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);
  // A tapped message opens what it is about once the panel is open.
  useEffect(() => {
    if (status !== "in") return undefined;
    return onNotificationTap((path) => router.push(path));
  }, [status]);
  return (
    <>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.page }, animation: "slide_from_right" }} />
      <ToastHost />
    </>
  );
}

export default function RootLayout() {
  const [loaded, failed] = useFonts({ Poppins_400Regular, Poppins_500Medium, Poppins_600SemiBold, Poppins_700Bold, Poppins_800ExtraBold, Poppins_900Black, Outfit_900Black });
  if (!loaded && !failed) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ErrorBoundary>
          <SessionProvider>
            <Root />
          </SessionProvider>
        </ErrorBoundary>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
