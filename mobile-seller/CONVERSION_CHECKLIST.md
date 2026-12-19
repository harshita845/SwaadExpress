# SwaadExpress Seller: conversion checklist

Status per row: **Verified** (run and seen working), **Built, not tested** (code written, needs a
device test), **Blocked** (cannot be finished yet, with what is needed), **Pending** (not built).

## Discovered inputs
| Input | Value | Source |
|---|---|---|
| Target app | Seller (grocery shop owners and staff) | user request + `GROCERY_IMPLEMENTATION_PLAN.md` |
| Web frontend | `Frontend/src/modules/Seller`, `Frontend/src/modules/Grocery/shared`, `Frontend/src/modules/Grocery/pos` | `Frontend/src/app/routes.jsx` (`/seller/*`) |
| Backend | `Backend/src/modules/quickCommerce` (`routes/seller.routes.js`, `routes/pos.routes.js`) | |
| Flutter wrapper | none (by decision, plan point 2) | `GROCERY_IMPLEMENTATION_PLAN.md` |
| App name / package | SwaadExpress Seller / in.swaadexpres.seller | plan said com.swaadexpress.seller; user changed it 2026-12-18 to match the other apps |
| Version | 1.0.0 (versionCode 1) | first release |
| API base URL | https://swaadexpres.in/api/v1 (`.env`) | mobile-restaurant/.env, web build |
| Socket URL | https://swaadexpres.in (`.env`) | same |
| Maps key | `.env` EXPO_PUBLIC_GOOGLE_MAPS_API_KEY | mobile-restaurant/.env |
| Push config | `google-services.json` in this folder (Firebase app in.swaadexpres.seller, added 2026-12-18) | Firebase project swaadexpress-dd14d |
| Test login | local test server: 9876543210 / `secret12` (Meena Stores); live DB demo shops: ask the owner for the logins | seed scripts |
| OTP (register / reset) | default test code 1234 in non-production backends | `core/otp` |

## Preconditions (checked 2026-12-18)
1. Target app stated: yes (seller). No wrapper: by decision.
2. Web and backend source present: yes. Wrapper: none by decision.
3. HTTPS backend responds: `GET /api/v1/health` 200. The grocery routes are not deployed yet
   (`/grocery/seller/auth/login` answers 404 in production), so API checks ran against the local
   test server.
4. Credentials: maps key present. `google-services.json` for in.swaadexpres.seller added later the same day; push
   works on the emulator; the closed-app ring still needs a real-phone test.
5. Login: test sellers on the local test server; OTP test code 1234.
6. Expo: logged in as harshita412. No EAS project for this app yet; release builds are made locally
   with Gradle and the seller keystore (see MEMORY.md section 9). The user asked for them on 2026-12-19.

## Auth (backend)
- Login: `POST /grocery/seller/auth/login {phone, password}` -> `{accessToken, refreshToken, role
  (SELLER | SELLER_STAFF), seller, staff, permissions}`. JWT bearer, no cookies.
- Register: `POST /auth/otp {phone, purpose:"signup"}`, then `POST /auth/register {otp, password,
  phone, shop fields}`. Reset: `/auth/otp {purpose:"reset"}` then `/auth/reset-password`.
- Refresh: `POST /food/auth/refresh-token {refreshToken}` -> new accessToken (refresh token slides,
  365 d). Logout: `POST /auth/logout {refreshToken}`. Expiry: a 401 after a failed refresh ends
  the session. Password change ends older sessions (`sessionsValidFrom`).
- Staff permissions: orders, products, stock, pos, parties, reports, finance, campaigns. Owner
  has all and owner-only pages (Staff, Shop details, Withdraw).

## Screens (web route -> native route, guard)
| Web route | Native route | Guard | Status |
|---|---|---|---|
| /seller/login | /login | signed out | Verified |
| /seller/register | /register | signed out | Built, not tested |
| /seller/reset-password | /reset-password | none | Built, not tested |
| /seller (Home: waiting / dashboard / tiles) | / | signed in | Verified |
| /seller/orders | /orders | approved + orders | Verified |
| /seller/returns | /returns | approved + orders | Verified |
| /seller/orders/:id | /orders/[id] | approved + orders | Verified |
| /seller/products | /products | approved + products or stock | Verified |
| /seller/products/new, /:id/edit | /products/new, /products/[id] | approved + products | Verified (new); edit Built, not tested |
| /seller/stock | /stock | approved + stock | Verified |
| /seller/reviews | /reviews | approved + products | Verified (empty list) |
| /seller/earnings | /earnings | approved + finance | Verified (view); withdraw Built, not tested |
| /seller/campaigns | /campaigns | approved + campaigns | Verified |
| /seller/staff | /staff | approved + owner | Verified (view); add staff Built, not tested |
| /seller/shop | /shop | signed in | Verified (view, map); save Built, not tested |
| /seller/notifications | /notifications | signed in | Verified |
| /seller/help, /help/:id | /help, /help/[id] | signed in | Verified (list); new question and thread Built, not tested |
| /seller/counter/till | /counter/till | approved + pos | Verified |
| /seller/counter/bills, /bills/:id | /counter/bills, /counter/bills/[id] | pos or reports | Built, not tested |
| /seller/counter/customers, /:id | /counter/customers, /[id] | parties or pos | Built, not tested |
| /seller/counter/suppliers, /:id | /counter/suppliers, /[id] | parties or pos | Built, not tested |
| /seller/counter/purchases, /:id | /counter/purchases, /[id] | stock | Built, not tested |
| /seller/counter/stock-count | /counter/stock-count | stock | Built, not tested |
| /seller/counter/reports | /counter/reports | reports, stock or pos | Verified (sales, CSV) |
| /seller/counter/settings | /counter/settings | pos | Built, not tested |
| Layout: header (menu, shop, open switch, bell), drawer menu, bottom bar, new-order window | (panel)/_layout | signed in | Verified |

Left out: the admin panel and every other app's screens (`/admin/quick-commerce/*`, customer
`/grocery/*`, rider jobs). The admin's view of a shop's counter uses the same POS pages but stays
on the web.

## APIs (all under /api/v1/grocery/seller unless noted)
Each returns `{success, data}`; the app reads `data`.
| Method and path | Used by | Status |
|---|---|---|
| POST /auth/otp, /auth/register, /auth/login, /auth/reset-password, /auth/logout | auth | Verified (login, logout); OTP, register, reset Built, not tested |
| POST /food/auth/refresh-token (shared) | API client | Verified |
| GET /me, PATCH /me, PATCH /me/availability, POST /auth/change-password | session, Shop, header switch | Verified (GET /me, availability shown); PATCH Built, not tested |
| POST, DELETE /push-token | push | Verified: the emulator app registers its FCM token (200) |
| GET /notifications, POST /notifications/read | bell, Notifications | Verified |
| GET /tickets, GET /tickets/:id, POST /tickets, POST /tickets/:id/messages | Help | Verified (list); create and reply Built, not tested |
| GET /categories, GET /brands | ProductForm | Verified |
| GET /dashboard, GET /waiting | Home, menu badges | Verified |
| GET /orders, GET /orders/:id, POST /orders/:id/accept, /packed, /cancel | Orders, new-order window | Verified (accept, packed); cancel Built, not tested |
| POST /orders/:id/return/decide, /return/received, /return/dispute | Returns | Built, not tested |
| GET /products, POST /products, GET/PATCH/DELETE /products/:id, PUT /products/:id/stock | Products, Stock | Verified (list, create); edit, delete, stock Built, not tested |
| GET /stock/history | Stock | Built, not tested |
| GET /reviews | Reviews | Verified |
| GET /finance/balance, /finance/earnings, GET/POST /finance/withdrawals | Earnings | Verified (balance, earnings); withdraw Built, not tested |
| GET /campaigns, PUT /campaigns/:id | Campaigns | Verified (GET) |
| GET/POST /staff, PATCH/DELETE /staff/:id, GET /staff/activity, GET/POST /staff/cash | Staff | Verified (GET); changes Built, not tested |
| /pos: GET/PATCH /settings, GET /products, GET /products/code/:code | Till, Settings | Verified (GET, code lookup) |
| /pos: GET/POST /bills, GET /bills/:id, POST /bills/:id/cancel | Till, Bills | Verified (create); cancel Built, not tested |
| /pos: GET/POST /parties, PATCH/DELETE /parties/:id, GET /parties/:id/ledger, POST /payments, /adjustments | Customers, Suppliers | Built, not tested |
| /pos: GET/POST /purchases, GET/PUT /purchases/:id, POST /purchases/:id/cancel | Purchases | Built, not tested |
| /pos: POST /stock-count | Stock count | Built, not tested |
| /pos: GET /reports/sales, /gst, /stock, /day-close | Reports | Verified (sales); gst, stock, day-close Built, not tested |
| POST /uploads/image, /uploads/file (shared) | Uploader | Verified (image); file Built, not tested |
| GET /food/admin/business-settings/public (shared) | support phone | Built, not tested |
| socket.io: grocery_new_order, grocery_order_update, grocery_product, grocery_ticket, grocery_account, grocery_withdrawal | session | Verified (grocery_new_order opens the window) |

## Design tokens (from `Frontend/src/shared/styles/global.css` and the seller pages)
Poppins; Outfit for the auth headline. Gold 50 #FBF7EB, 100 #F6EDCF, 200 #EEDBA0, 300 #E6C35C,
400 #D4AF37, 500 #B8902A, 600 #8C6914, 700 #7A5C12, 800 #5E4710, 900 #43330D; ink #0B0B0B; primary
#8C6914; border #ECE5D3; input #E6DEC8; panel background #FAF7EE; header/drawer #0F0C07; header
accent #F3D27A; radius 10 px (cards 12 px). Bronze pill = purple-100 #EDE3D1 / purple-700 #5A421F.

## Native capabilities (no wrapper; from the web panel)
| Capability | Web | Native | Status |
|---|---|---|---|
| New order ring | looping wav while an order waits | native alarm-stream ring + card (Mute / View / Accept), closed app included; expo-audio loop fallback | Verified in the open app (native alarm ring, stops on Accept); closed app Built, not tested (needs a server with the Firebase service account) |
| Push | web push (FCM) | FCM via expo-notifications, tap opens the order | Built, not tested on a real phone (google-services.json added) |
| Uploads | file input | camera, gallery, PDF picker | Verified (camera); gallery, PDF Built, not tested |
| Printing | iframe print | expo-print | Verified (packing slip, bill) |
| CSV | download | share sheet | Verified |
| Barcode | USB scanner into the search box | camera scanner + typing | Verified (typed code, camera opens); reading a real code Built, not tested |
| Phone calls | tel: links | tel: links | Built, not tested |
| Map | Google Maps JS | react-native-maps | Verified (shows, marker); search, drag Built, not tested |

## State and data fetching (kept the same)
`useQuery` (load, reload on dependency change, poll every N ms while visible, reload on the
"seller data changed" event, drop out-of-order answers, keep data on a failed background refresh),
`useFilters` (filters in the route, page resets on change), `useAction` (one at a time, toasts),
`useForm`. Session in a React context. No other state library.

## Checks run (2026-12-18)
- `npx expo lint`: 0 problems. `npx expo-doctor`: 20/20. `npx expo export --platform android`: OK.
- API checks against the local test server: all listed GETs, push-token save/remove, refresh, 401 on a bad token.
- Debug build on the emulator (`npx expo run:android --variant debug`), walked through: login, Home,
  drawer (back closes it), new order by socket with ring, accept, packing slip, mark packed (back
  closes the dialog first), add product with camera photo and date, till by barcode and by size,
  cash payment with change, bill print, reports CSV share, every drawer page, logout.
- Fixed during the walkthrough: narrow tables now fill their card; order numbers no longer wrap;
  floating Save no longer covers the end of the Shop page; camera preview no longer spills out of
  the scanner window; date pickers moved off the deprecated `onChange`.
- No release build made that day.

## Checks run (2026-12-19)
- End-to-end on a fresh local test server, all roles connected (admin, seller, customer, rider, DB):
  grocery order to delivery 30/30, food order to delivery 24/24 (shared rider), grocery return to
  refund 22/22. Web (Playwright): seller, admin, customer and rider pages pass; the few misses were
  test-order artifacts, checked by hand.
- Native, emulator, debug builds of all four apps: seller (new package) logs in, saves its push
  token, rings on a new order and stops on Accept; user app places grocery and food orders; delivery
  app delivers both; restaurant app rings and accepts the food order.
- Seller keystore made (not in git): `keystores-backup/seller/` at the repo root.
  SHA1 74:91:BD:42:63:91:C9:36:17:5A:B8:93:6C:CF:2D:65:71:C8:FA:5A.
- Release APK and AAB 1.0.0 (1) built locally, signed with that keystore (checked with apksigner),
  API https://swaadexpres.in/api/v1. Fixed for it: assets/images/hero_bg was a JPEG named .png,
  which the release resource compiler rejects; renamed to hero_bg.jpg.

## Device test list
On a real phone with the release build, after `google-services.json` is added:
1. Log in; allow notifications. Log in as a staff member: only their pages show.
2. App closed and screen locked: place an order. The phone rings with the "NEW GROCERY ORDER" card;
   Accept from the card accepts it; Mute stops the sound; View opens the order.
3. App open: a new order rings and shows the window; accepting from another device stops the ring.
4. Tap a push notification (order, ticket reply, withdrawal): it opens the right page.
5. Scan a real product barcode in the till and in Purchases.
6. Upload from the gallery and a PDF (shop documents); open the uploaded file.
7. Print a bill and a packing slip to a real or PDF printer.
8. Share a CSV to WhatsApp / Drive and open it.
9. Shop: search an address on the map, drag the marker, save.
10. Call support from Help (tel: link).
11. Register a new shop and reset a password with a real OTP.
12. Counter: hold a bill, credit sale to a customer, record a payment, a purchase, a stock count,
    day close, cancel a bill.
13. Turn the shop off and on from the header switch.
14. Poor network: a save shows an error and is not sent twice.
