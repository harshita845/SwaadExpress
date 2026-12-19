# mobile-seller: project memory

## 1. What this app is
SwaadExpress Seller: the native Android app for grocery shop owners and their staff. It is a
conversion of the web seller panel, not a redesign.
- Web panel (the specification): `Frontend/src/modules/Seller` (route `/seller/*`), plus the shared
  grocery UI it uses, `Frontend/src/modules/Grocery/shared`, and the shop counter
  `Frontend/src/modules/Grocery/pos`.
- Backend: `Backend/src/modules/quickCommerce` (API `/api/v1/grocery/seller/...`, counter under
  `/grocery/seller/pos/...`).
- There is no Flutter wrapper for the seller app (decided in `GROCERY_IMPLEMENTATION_PLAN.md`).

## 2. Discovered inputs
| Input | Value | From |
|---|---|---|
| App name | SwaadExpress Seller | `GROCERY_IMPLEMENTATION_PLAN.md` (user decision) |
| Android package | in.swaadexpres.seller | user decision 2026-12-18 (plan said com.swaadexpress.seller) |
| Version | 1.0.0, versionCode 1 (first release) | no wrapper to continue from |
| API base URL | `EXPO_PUBLIC_API_BASE_URL` in `.env` (https://swaadexpres.in/api/v1) | same value as mobile-restaurant/.env and the web build |
| Socket URL | `EXPO_PUBLIC_SOCKET_URL` in `.env` | same |
| Maps key | `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` in `.env` | mobile-restaurant/.env |
| Icon, splash, logo | `assets/` copied from mobile-restaurant (same SwaadExpress logo as `Frontend/public/logo.png`); auth banner `assets/images/hero_bg.png` from `Frontend/public/images` | |
| Ringtone | `assets/sounds/seller_order_ring.wav` = the web panel's `restaurant-order-ring.wav` | |

## 3. Stack
Expo SDK 58, React Native 0.88, React 19.3, JavaScript only, Expo Router.
- axios: the one API client (`src/api/client.js`). socket.io-client: live shop events, as the web.
- expo-secure-store: tokens. AsyncStorage: the till's unfinished bill and small caches.
- expo-notifications + `modules/order-alert` (native, copied from mobile-restaurant): push, and a
  looping "NEW GROCERY ORDER" ring with Mute / View / Accept, even when the app is closed.
- expo-audio: the in-app ring when the native module is missing.
- expo-camera: barcode scanning (the web relies on a USB scanner typing into the search box).
- react-native-maps: shop location picker. Google Places API (New) text search over REST for the address search.
- react-native-svg: the sales bar chart and the auth page leaves. expo-print: bills and packing
  slips. expo-file-system + expo-sharing: CSV reports. expo-image-picker / expo-document-picker:
  uploads. @react-native-community/datetimepicker: date and time fields.
- Fonts: Poppins (body, as the web) and Outfit (auth headline), bundled.

## 4. Folder structure and conventions
- `src/app/`: routes only (thin files). `(panel)/` is the signed-in shell (header, drawer, bottom
  bar, new-order window); `login`, `register`, `reset-password`, `order-alert` sit outside it.
- `src/screens/`: one file per web page (same names as `Frontend/src/modules/Seller/pages`).
- `src/pos/`: the counter, one file per web file in `Grocery/pos`.
- `src/components/`: pieces used by several screens (ProductForm, ShopForm, StockModal, NewOrders,
  shell, auth frame).
- `src/ui/`: the native version of `Grocery/shared/ui.jsx` (Page, Card, Button, Pill, Table, Modal,
  FormModal, ConfirmButton, Field, Form/useCheck, Table, Tabs, Pager... all in `ui/index.js`;
  Select, DateInput, Picture, Uploader in `ui/inputs.js`; camera barcode reader in `ui/Scanner.js`;
  SalesChart, Toast, ErrorBoundary). `src/ui/theme.js` holds
  every colour, radius and font token, taken from `Frontend/src/shared/styles/global.css`.
- `src/lib/`: format, hooks (useQuery, useFilters, useAction, useForm), push, ring, print, csv.
- New screen: add the screen in `src/screens`, a route file in `src/app/(panel)` wrapped in
  `<Allowed>` with the web's permission, and a `MENU` entry in `src/menu.js` if it is in the menu.

## 5. Auth
Same contract as the web panel: `POST /grocery/seller/auth/login` (phone + password) returns
`{accessToken, refreshToken, role, seller, staff, permissions}`. Tokens live in SecureStore
(`seller_accessToken`, `seller_refreshToken`). Every request sends `Authorization: Bearer`. A 401
refreshes once through `POST /food/auth/refresh-token` (single flight); if that fails the session
ends and the app shows the login. On start, `GET /grocery/seller/me` loads the shop; a network error
keeps the user signed in and shows "Try again" (as the web). Logout removes the push token, calls
`/auth/logout` with the refresh token and clears SecureStore. Changing the password returns new
tokens (other devices are logged out by the server).

## 6. API layer
`src/api/client.js`: base URL from config, 30 s timeout (uploads 5 min), Bearer token, refresh on
401, one error message format. `src/api/seller.js`: `sellerApi` and `counterApi` with get/post/put/
patch/del that return `data.data`, exactly like the web's `makeApi`. Screens never call axios.
Errors are shown with a toast by `useAction`, or with "This could not be loaded / Try again" by
`<Loaded>`. POST/PUT/PATCH/DELETE are never retried automatically.

## 7. Web to native decisions
- Tailwind classes -> `StyleSheet` + `ui/theme.js`. Same Poppins font and gold tokens.
- Radix dialogs -> RN `Modal` card (back button closes it first). `<select>` -> a picker window.
  `<input type=date|time|datetime-local>` -> the native date/time picker.
- Tables: the web scrolls them sideways at phone width; the app does the same (`Table` in
  `ui/index.js`); the last column takes spare width so a narrow table fills its card.
- URL filters (`useSearchParams`) -> route params (`router.setParams`), so Back keeps the filters.
- `window` events (`sellerDataChanged`) -> a small event emitter (`lib/events.js`).
- Browser push -> FCM through expo-notifications; the app registers with
  `POST /grocery/seller/push-token {platform:"mobile", deviceId, nativeAlert}`.
- Looping `<audio>` ring -> native order-alert module (alarm stream), or expo-audio when missing.
- Google Maps JS + Places Autocomplete -> react-native-maps + Places API (New) text search REST.
- `recharts` bar chart -> SVG bars with the same colours and a tap tooltip.
- Print iframe -> expo-print with the same receipt HTML. CSV download -> file + share sheet.
- `localStorage` till draft -> AsyncStorage (same key `grocery_till_<shopId>`).
- `crypto.randomUUID` -> expo-crypto.
- USB barcode scanner -> camera scanner button next to the search boxes (typing still works).
  The CameraView uses `ratio="4:3"` (FIT): Android does not clip the camera surface by overflow.
- Counter page guard: `src/pos/Gate.js` (the web's per-page counter permission check).
- Terms / Privacy links on the auth pages open the same web pages in the browser.

## 8. Backend changes (all additive)
- `Backend/src/modules/quickCommerce/routes/schemas.js`, `routes/seller.routes.js`: the seller
  push-token route also takes `deviceId` and `nativeAlert` and, for `platform:"mobile"`, saves the
  phone as a push device (so it can ring natively); removing it removes the device too.
- `services/notify.service.js` `sellerAlertFields()`, `services/checkout.service.js`: a shop's new
  order is sent as a ringing alert (`alertKind: grocery_seller_order`); web tokens still get the
  normal notification.
- `services/order.service.js`: accepting or cancelling an order sends "stop ringing" to the shop's
  phones. `core/notifications/orderAlert.service.js`: that message can reach SELLER devices.

## 9. Commands
- Install: `npm install` (then `npx expo install <pkg>` for new packages).
- Run: `npx expo start`, or `npx expo run:android --variant debug` for a dev build (native
  modules). Fast Refresh may not pick up edits on the emulator: reload from the dev menu.
- Lint: `npx expo lint`. Checks: `npx expo-doctor`, `npx expo export --platform android`.
- Test against a local server: write a temporary `.env.local` with the local URLs (Expo reads the
  files, not shell variables) and delete it afterwards.
- Release: there is no EAS project for this app, so build locally with Gradle (toolchain in
  `~/android-build`; `source ~/android-build/env.sh`). Make sure no `.env.local` exists, then:
  `npx expo prebuild --platform android --clean`, and in `android/`:
  `NODE_ENV=production ./gradlew :app:assembleRelease :app:bundleRelease` with
  `-Pandroid.injected.signing.store.file=<repo>/keystores-backup/seller/credentials/android/keystore.jks`
  and the store password, key alias and key password from `keystores-backup/seller/credentials.json`
  (never commit or print them). Outputs: `app/build/outputs/apk/release/app-release.apk` and
  `app/build/outputs/bundle/release/app-release.aab`.
- Keystore: `keystores-backup/seller/` (git-ignored; keep a copy off this Mac). SHA1
  74:91:BD:42:63:91:C9:36:17:5A:B8:93:6C:CF:2D:65:71:C8:FA:5A. If an EAS project is made later,
  upload it with `npx eas-cli credentials` so EAS signs with the same key.

## 10. Known issues
See "Blocked" and "Built, not tested" rows in `CONVERSION_CHECKLIST.md`. Main ones:
- Push and the closed-app ring: `google-services.json` (Firebase app in.swaadexpres.seller) is in
  place; still to be tested on a real phone against a server with the Firebase service account.
- The grocery backend is not deployed yet; production answers 404 for `/grocery/seller/*`.

## 11. Assumptions
- No Flutter wrapper: name, package and version come from the plan; icon and splash reuse the
  SwaadExpress assets of the other apps.
- The auth pages follow the redesigned web auth frame on disk (AuthFrame.jsx, 2026-12-18 21:06).
