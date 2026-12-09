# Restaurant app: screen conversion guide

Read **`/Users/harshitabade/Documents/SwaadExpress/mobile-user/docs/SCREEN_GUIDE.md`** first. Every rule in it applies here too: conversion not redesign, phone width only, no mock data, all requests go through `src/api`, `FlatList` for long lists, cleanup, no package installs, shared files are read-only, code style, and the "before you finish" checks.

This file lists only what is different for the restaurant partner app.

## Paths and sources

| | |
|---|---|
| App folder | `/Users/harshitabade/Documents/SwaadExpress/mobile-restaurant` (package `in.swaadexpres.restaurant`) |
| Web source | `Frontend/src/modules/Food/pages/restaurant/**`, `components/restaurant/**` and the hooks they import |
| Audits | `docs/audit/routes-and-design.md`, `docs/audit/api-and-auth.md` |
| Data layer | `docs/API_MAP.md`: every endpoint function and context hook |
| Shell components | `docs/SHARED_COMPONENTS.md` (written by the shell agent) |
| Reference screenshots | `.reference/` at 390px. `loggedout/` has the auth screens; logged-in screens are added once the test restaurant is approved. |

## Differences from the user app

### Theme

- **Light only.** The restaurant panel has no dark mode, and its `dark:` classes never switch on. Ignore them.
- **SwaadExpress gold.** `colors.primary` defaults to `#8C6914` (`--rt-primary`), strong `#5E4710`.
- **Palette re-skin.** The web's `global.css` remaps Tailwind `rose/orange/blue/indigo/sky` to the gold scale and `purple/violet/pink/fuchsia` to bronze. Port those classes with the remapped values, not stock Tailwind hex.
- **Web tokens:** page `--background` `#FAF8F3`, `--input` `#E6DEC8`, `--border` `#ECE5D3`, `--muted-foreground` `#6B6152`. `rounded-sm/md/lg/xl` are 6/8/10/14 px.
- **Navbar:** cream gradient `#FFFDF7` → `#FBF4E2` (top to bottom) with gold icons and dark text; bottom nav is a white pill with a `#F6EDCF` active tab.
- **Button rule:** `restaurantTheme.css` forces black and `gray-900` buttons to the primary color. Copy that.
- **Fonts:** Poppins. The web loads weights 300–800 only, with `font-synthesis: none`: `font-black` renders as ExtraBold and `italic` renders upright (the shared `Text` does both, and applies Tailwind's default line heights).
- **Margins:** Tailwind v4 `space-y-*` has zero specificity and block margins collapse on the web; RN adds them, so subtract where both apply.

### Routes

- Native paths are the web paths without the `/food/restaurant` prefix. The orders home (`OrdersMain`) is `/`.
- Auth routes are `/welcome`, `/login`, `/otp`, `/signup`, `/onboarding`, `/pending-verification`, `/privacy`, `/terms`.
- Protected screens: `export default withProtected(Screen)`. The shell adds the block-guard behavior.

### Back behavior

- Use `useAppBack()` from `src/navigation/back.js` wherever the web uses `useRestaurantBackNavigation`.
- Use `router.back()` wherever the web uses `navigate(-1)`.
- The Android back button is bound globally.

### New orders

- The ring, countdown, pickup-OTP modal and socket all live in `RestaurantNotificationsContext`.
- **Screens never open their own socket** and never play sounds themselves. Read state and actions from the context.

### Approval reset

Any profile edit or image upload puts an approved restaurant back to `pending` on the backend. Copy exactly what the web does around these edits, and don't add extra warnings.

### Images

- **Unrecoverable on web:** the Welcome carousel images (`loginbanner1-4.png`) and `loginbanner.png` are corrupted. Keep their space with an empty `View` of the same size, and don't `require()` them.
- **Valid images:** `Frontend/public/restaurant-banner.jpg` and anything `file` reports as an image. Copy valid ones into `assets/images/` at the same relative path.

### Charts

The Dashboard's recharts become react-native-svg drawings. Keep the same chart type, data, colors and axis labels. Don't add a chart library.

### Excel bulk upload (Inventory)

Build everything except parsing the file. Excel parsing is on hold: SheetJS can't be installed under the npm `allow-remote` setting. Leave a clearly isolated `parseInventoryExcel(fileUri)` function that throws `"Excel import not available yet"`, and report it.

## Gotchas (React Native 0.88 / SDK 58)

These were found the hard way in the user app.

| Problem | What to do |
|---|---|
| `StyleSheet.absoluteFillObject` no longer exists | Spreading it silently does nothing. Use `StyleSheet.absoluteFill`. |
| Custom `tabBar` props | It receives `{state, descriptors, emitter, navigateToTab, insets}`. There is no `navigation`. |
| Overlapping or animated `VideoView`s | Need `surfaceType="textureView"`. |
| Several inputs passing focus between each other (OTP boxes) | They lose characters on Android. Use one hidden input that drives display boxes, like mobile-user's `LoginScreen`. |
| Release-only problems | Test real interactions (taps), not only deep links. |

## Memory rules

The machine has 7 GB of RAM:

- Run heavy commands one at a time.
- Run ESLint only on your own files.
- Run `npx expo export --platform android --output-dir /tmp/claude-1000/<scratchpad>/5f0a0c79-b9dd-445b-aef5-42a86afe5866/scratchpad/export-<area>` once, at the end. If it fails on another agent's unfinished file, say so and don't retry in a loop.
