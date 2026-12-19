# Grocery module: implementation plan

Target: the existing SwaadExpress `Backend`, `Frontend`, `mobile-user` and `mobile-delivery` folders.
`harshu-panchal/A-to-Z-grocery-QC` is a read-only reference for features and layout. All code is written fresh.
Nothing is pushed to GitHub or deployed until you ask.

## 1. What the result looks like

Four applications, each with a web app and an APK: **user, restaurant, delivery, seller**. SwaadExpress branding, gold colours and components everywhere.

- **User (web and native):** a **Food | Grocery** toggle at the top of Home. Food stays as it is.
- **Admin (web):** a **Food | Grocery** toggle in the sidebar. It swaps the menu and pages; the login stays the same.
- **Delivery (web and native):** the same delivery boys, login and online switch. Grocery orders arrive with a "Grocery" label.
- **Seller (web now, APK later):** its own panel at `/seller` with its own login and role, including shop counter billing and staff logins. `mobile-seller` is not built now.
- **Restaurant (web and native):** no grocery code at all.

## 2. Common and separate parts

| Common: existing SwaadExpress code is reused | Separate: grocery folder |
|---|---|
| Customer login (OTP), profile, saved addresses, wallet | Categories, products, brands, stock |
| Delivery boys: signup, approval, location, order limit, cash, withdrawals | Grocery cart, wishlist, checkout, orders, returns |
| Admin login and sub-admins (nine "Grocery ..." permissions) | Sellers, staff, seller payouts, commissions |
| Razorpay, Google Maps, SMS, Firebase keys | Coupons, campaigns, home page sections |
| Push notifications, image uploads, live socket server, scheduler | Shop counter (POS) |

## 3. Where the code goes

```
Backend/src/modules/quickCommerce/    models, services, routes, middleware, jobs, adapters, utils
Frontend/src/modules/Grocery/         customer and admin pages
Frontend/src/modules/Seller/          the seller application
mobile-user/src/...                   grocery screens
mobile-delivery/src/...               grocery jobs
```

API: `/api/v1/grocery/...` (customers: `/user`, sellers: `/seller`, riders: `/delivery`, admin: `/admin`).
Web: `/grocery/...`, `/seller/...`, `/admin/quick-commerce/...`.

## 4. Phases

1. **Backend: done, not deployed.** 15 grocery tests and the 64 existing tests pass.
2. **Admin: done, not deployed.** Food | Grocery toggle, menu and all grocery pages. The shop counter page for admins comes with phase 4, which builds that screen.
3. **Customer and delivery websites: done, not deployed.** Food | Grocery toggle, shopping, cart, checkout, tracking, returns, reviews and help; grocery offers, jobs and history for delivery boys.
4. **Seller web app** at `/seller`, complete, so it can be converted to an APK.
5. **Native user app:** grocery screens.
6. **Native delivery app:** grocery offers, pickup, customer code, cash, return pickup.
7. **Final check:** food regression in all apps, then new user and delivery APKs.

## 5. Existing backend files that were edited

| File | Edit |
|---|---|
| `src/routes/index.js` | Mounts the grocery routes |
| `scheduler-server.js` | Starts the grocery timers (no extra server process) |
| `src/config/socket.js` | A live room for each seller |
| `src/core/notifications/firebase.service.js` | Pushes to sellers |
| `deliveryMultiOrderSettings.service.js`, `order-dispatch.service.js` | Grocery jobs count in the rider's order limit |
| `order-delivery.service.js`, `payoutBalances.service.js` | Grocery cash and pay count in the rider's totals |

Existing admin pages edited in phase 2, all in `Frontend/src/modules/Food/`: `AdminSidebar.jsx` (toggle and menu), `AdminLayout.jsx` (live grocery alerts), `AdminRouter.jsx`, `ProtectedRoute.jsx` and `SubAdminForm.jsx` (grocery permissions).

Existing pages edited in phase 3, all in `Frontend/src/modules/`:
- `Food/`: `routes.jsx` (the `/grocery` pages), `HomeHeader.jsx`, `DesktopNavbar.jsx`, `Home.jsx` (toggle on the "coming soon" screen) and `Orders.jsx` (toggle), `useAppBackNavigation.js`, `useDeliveryNotifications.js` (passes grocery messages on).
- `auth/pages/Login.jsx`: returns to grocery after login when the customer came from there.
- `DeliveryV2/pages/`: `DeliveryHomeV2.jsx`, `OrdersV2.jsx`, `HistoryV2.jsx`.

The toggle disappears from the food pages when grocery is switched off in the admin settings.

## 6. Before going live

- Real categories, products and approved sellers.
- A check of the server's memory.
- The new delivery APK has to reach the riders before grocery is switched on: the current app cannot accept grocery orders.
- Real SMS codes instead of the default 1234, since seller signup and password reset use them.

## 7. Your decisions

Answers to section 7:

1. Yes, make the edit in the food dispatch code. Grocery orders must count in the rider's active-order count (order-dispatch.service.js and deliveryMultiOrderSettings.service.js) and grocery COD must count towards the rider's cash limit. Food must work exactly as before when there are no grocery orders.

2. Neither option. I want 4 separate applications, each with a web app and an APK: user, restaurant, delivery and seller. Do NOT merge anything grocery-related into the restaurant app (web or mobile-restaurant).
   - Seller web app: a separate seller panel in Frontend at /seller, with its own login, own pages and own auth role.
   - Seller APK: will be a new mobile-seller folder. Do not build it now. I will convert the seller web panel into an Expo APK later with my Native Converter prompt, after the backend is deployed and the seller web panel is finished. So build the seller web panel completely and cleanly so it can be converted.
   - Seller APK details for later: app name "SwaadExpress Seller", package name com.swaadexpress.seller. There is no Flutter wrapper for the seller app.

Section 8:
- Use SwaadExpress branding everywhere, not "A to Z". Keep the SwaadExpress UI, colours and components so grocery looks like part of the same app.
- I will add real categories, products and sellers before going live.
- Yes, check the server memory before going live.

Safety rule for the A-to-Z-grocery-QC repo:
It contains hidden malware in backend/init, frontend/init and frontend/postcss.config.js. Use that repo only as read-only reference. Never copy, run, install or build anything from it: no init files, no config files, no package.json scripts, no npm install. Write all code fresh inside SwaadExpress. If you find any other obfuscated or hidden code in it, stop and tell me.

Go ahead with the backend first.

also test the grocery flow and food flow after completing all phases. also make complete admin of grocery. make sure flow should not break of food test it completely both food and grocery 
also unable to see grocery due to no grocery shops add 2 shops for indore and client place