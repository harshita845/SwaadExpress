// How much of the screen's bottom edge the open keyboard covers (the trip sheets are absolute overlays, so
// they lift themselves). Android's keyboardDidShow leaves out the navigation bar, which these sheets still
// draw under, so it is added back here, as in ui/Sheet.js. Without it the sliders end up behind the keyboard.
import { useEffect, useState } from "react";
import { Keyboard, Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export default function useKeyboardHeight() {
  const { bottom } = useSafeAreaInsets();
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", (e) => setHeight(e.endCoordinates?.height || 0));
    const hide = Keyboard.addListener("keyboardDidHide", () => setHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return height > 0 && Platform.OS === "android" ? height + bottom : height;
}
