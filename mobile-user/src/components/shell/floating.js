// Shared placement helpers for the floating shell pieces (bottom nav, cart pill, active-order card).
import { useSafeAreaInsets } from "react-native-safe-area-context";

// The web bottom nav floats over the page: a 68px pill with max(safe-area, 12px) below it.
export const BOTTOM_NAV_PILL_HEIGHT = 68;
export const WEB_BOTTOM_NAV_HEIGHT = BOTTOM_NAV_PILL_HEIGHT + 12;

/**
 * Distance from the screen bottom to the top of the floating bottom nav. Tab screens add it
 * to the bottom padding of their scroll content so the last item can scroll above the nav.
 */
export function useBottomNavSpace() {
  const insets = useSafeAreaInsets();
  return BOTTOM_NAV_PILL_HEIGHT + Math.max(insets.bottom, 12);
}

/**
 * Converts a web `fixed bottom-[N px]` offset into a `bottom` for an absolutely positioned
 * view inside a screen. Screens extend under the system navigation bar, so its inset is
 * added. On tab screens the view keeps the web's offset relative to the nav and never
 * goes below the nav's top edge.
 */
export function useFloatingBottom(webBottom, hasBottomNav) {
  const insets = useSafeAreaInsets();
  const navSpace = useBottomNavSpace();
  if (hasBottomNav) return navSpace + Math.max(0, webBottom - WEB_BOTTOM_NAV_HEIGHT);
  return webBottom + insets.bottom;
}

/**
 * Measures a tapped view for the fly-to-cart animation. Resolves to the cart's
 * `sourcePosition` shape: the view's center in window coordinates.
 * Usage: addToCart(item, await measureSourcePosition(buttonRef)).
 */
export function measureSourcePosition(ref, extra = {}) {
  return new Promise((resolve) => {
    const node = ref?.current;
    if (!node?.measureInWindow) {
      resolve(null);
      return;
    }
    node.measureInWindow((x, y, width, height) => {
      if (![x, y, width, height].every(Number.isFinite)) {
        resolve(null);
        return;
      }
      resolve({ viewportX: x + width / 2, viewportY: y + height / 2, ...extra });
    });
  });
}
