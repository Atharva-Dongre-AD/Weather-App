# ATMOS System Architecture

## 1. Monorepo Topology

```text
Weather-App/
├── apps/
│   ├── web/        React 19 + TypeScript + Vite + Tailwind CSS + R3F + MapLibre + Workbox PWA
│   └── server/     Node.js + Express + TypeScript + Mongoose + BullMQ + web-push + Zod
├── packages/
│   └── shared/     Shared types, Zod schemas, Haversine utils, CPCB/US EPA AQI calculators, Intelligence & Activity engines
├── tests/          Playwright end-to-end tests
└── docs/           Architecture & deployment documentation
```

## 2. Browser GPS vs Closed-App Monitoring

ATMOS explicitly distinguishes between two monitoring modes:

1. **Active Foreground GPS Monitoring (`navigator.geolocation.watchPosition`)**:
   - Runs only while the web application is open and live tracking is enabled.
   - Evaluates movement with `evaluateSignificantMove`: ignores fixes worse than 2,500 m accuracy, enforces a 60-second cooldown, and triggers environmental refreshes only after moving ≥ 500 m (Haversine distance).
2. **Closed-App Background Monitoring (BullMQ + Redis Worker + Web Push)**:
   - Ordinary browser PWAs cannot poll live GPS hardware after the tab or app is closed.
   - Instead, the backend worker evaluates the user's **explicitly authorised last-known location** (subject to a configurable expiry, default 24 h) or **saved Home / Work / College coordinates**.
   - Nearby devices are grouped via `clusterCoordinatesKey` (`LOCATION_CLUSTER_PRECISION=2`, ~1.1 km cells) to minimize external API calls.

## 3. Environmental Intelligence & AQI Integrity

- **Indian CPCB NAQI (0–500)** and **US EPA AQI (0–500)** are calculated from pollutant concentrations (`PM2.5`, `PM10`, `NO₂`, `O₃`, `CO`, `SO₂`) using official breakpoint tables.
- OpenWeather's native `1–5` index is never multiplied or rescaled to `0–500`.
- Alert generation applies category-based triggers, hysteresis exit buffers, per-device cooldown windows (`cooldownMinutes`), quiet hours (bypassed only for `critical` severity), and MongoDB-backed deduplication keys (`dedupeKey`).

## 4. Native Web Push Flow

1. User clicks **Enable Smart Alerts** (explicit gesture).
2. Browser grants `Notification.permission` and creates a `PushSubscription` using the server's VAPID public key.
3. Subscription keys (`endpoint`, `p256dh`, `auth`) are persisted in MongoDB tied to an HMAC-authenticated anonymous `deviceId`.
4. Background worker or location-change endpoint calls `web-push` to send encrypted payloads to the browser's push service.
5. Service Worker (`apps/web/src/sw.ts`) intercepts `push`, calls `registration.showNotification()`, and routes `notificationclick` to validated internal paths.
6. `404` / `410` responses automatically mark push subscriptions `expired`.

## 5. Future Native Mobile Roadmap (Capacitor / React Native)

If continuous background GPS geofencing while the app is terminated becomes a requirement:
- Wrap `@atmos/web` with **Capacitor** (`@capacitor-community/background-geolocation`) or build a **React Native** client consuming the existing `/api/v1/*` backend and `@atmos/shared` engine.
- Replace Web Push with **FCM (Android)** and **APNs (iOS)** native device tokens alongside existing VAPID Web Push subscriptions.
