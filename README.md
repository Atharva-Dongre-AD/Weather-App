# ATMOS — Intelligent Environmental & Weather Companion

> **Know your atmosphere.**  
> *Environmental intelligence, wherever you go.*

ATMOS transforms a static city-lookup weather app into a proactive, location-aware environmental intelligence platform featuring real-time GPS monitoring, scientifically accurate Indian CPCB / US EPA AQI evaluation, rainfall prediction alerts, native OS Web Push notifications, interactive MapLibre spatial exploration, and an editorial 3D atmospheric web interface.

---

## Table of Contents

1. [Problem Statement & Unique Selling Proposition](#problem-statement--unique-selling-proposition)
2. [Core Features](#core-features)
3. [Technology Stack](#technology-stack)
4. [System Architecture](#system-architecture)
5. [Core Workflows](#core-workflows)
6. [Database Structure](#database-structure)
7. [API Documentation](#api-documentation)
8. [Installation & Local Development](#installation--local-development)
9. [Docker Setup](#docker-setup)
10. [Testing & Verification](#testing--verification)
11. [PWA Installation & Browser Compatibility](#pwa-installation--browser-compatibility)
12. [Deployment](#deployment)
13. [Security, Privacy & Known Limitations](#security-privacy--known-limitations)
14. [Future Scope](#future-scope)

---

## Problem Statement & Unique Selling Proposition

Traditional weather apps are passive dashboards: users have to open them and manually query a city to see whether conditions changed. People commuting or travelling through changing air-quality zones or approaching rain bands often discover poor AQI or sudden storms too late.

**Primary USP:** ATMOS acts as a proactive personal environmental companion:
- **While active in the browser**, it monitors GPS movement using Haversine distance thresholds (`≥ 500 m`, `≥ 60 s` cooldown, rejecting low-accuracy fixes) and immediately evaluates weather and air quality shifts.
- **When closed**, a BullMQ + Redis background worker monitors the user's explicitly authorised **last-known location** (within a configurable expiry window) or **saved Home / Work / College locations**, delivering **native operating-system Web Push notifications** when AQI thresholds are crossed or rain is imminent.

> **Technical Honesty:** Ordinary browser PWAs cannot poll live GPS hardware continuously after the browser tab or app is closed. ATMOS clearly separates active foreground GPS tracking from closed-app monitoring of authorised last-known or saved places.

---

## Core Features

- **Interactive 3D Atmospheric Hero**: React Three Fiber + Drei orbital sphere with translucent Electric Citron core, titanium rings, atmospheric particles, condition-adaptive materials (rain, poor AQI, night), pointer parallax, IntersectionObserver throttling, `prefers-reduced-motion` support, and static SVG fallback when WebGL is unavailable.
- **Editorial Bento Dashboard**: Current weather, feels-like, high/low, segmented semicircular AQI gauge, Wind Compass, Humidity Vessel, UV Exposure Scale, 6-hour Rain Timeline, Barometric Pressure Sparkline, and Solar Cycle Arc.
- **Environmental Intelligence Engine (`@atmos/shared`)**:
  - Accurate **Indian CPCB NAQI (0–500)** and **US EPA AQI (0–500)** breakpoint calculations (`PM2.5`, `PM10`, `NO₂`, `O₃`, `CO`, `SO₂`)—never distorting OpenWeather's `1–5` scale.
  - AQI threshold-crossing, deterioration, improvement (with hysteresis), and PM2.5 spike detection.
  - Rain prediction windows (15-min when provider-supported, 1h & 2h hourly windows), heavy rain, thunderstorm, extreme heat, strong wind, and high UV advisories.
  - Cooldown, quiet-hours, and MongoDB deduplication keys to eliminate alert spam.
- **Personal Recommendations & Daily Briefing**: Rule-based actionable advice and best outdoor time window based on actual retrieved data.
- **Activity Suitability Engine**: Weighted `0–100` comfort scoring for Walking, Running, Cycling, Cricket, Outdoor Exercise, and General Commuting with severe-condition overrides and non-medical disclaimers.
- **Interactive MapLibre Explorer**: Mineral-grey styled spatial explorer with live RainViewer precipitation radar overlay, discrete modelled grid observations (never fake interpolated street heatmaps), saved-place markers, zoom/recenter controls, and debounced coordinate inspection.
- **Native System Push & Installable PWA**: Workbox `injectManifest` Service Worker (`push` + `notificationclick`), VAPID subscriptions, IndexedDB offline cache with explicit `Cached data` timestamps, and standalone installability.

---

## Technology Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 19, TypeScript, Vite, Tailwind CSS v4, Motion for React, GSAP + ScrollTrigger, Three.js, React Three Fiber, Drei, React Router, TanStack Query, Zustand, Recharts, MapLibre GL JS, Lucide React, Radix UI |
| **Backend** | Node.js 20+, Express.js, TypeScript, MongoDB, Mongoose, Zod, Helmet, CORS, Express Rate Limit, `web-push` (VAPID), Redis + BullMQ, Pino |
| **PWA & Offline** | `vite-plugin-pwa`, Workbox (`injectManifest`), Push API, Notifications API, IndexedDB (`idb`) |
| **External APIs** | Open-Meteo Forecast & Air Quality / CAMS (primary, key-free, CC-BY 4.0), OpenWeatherMap (optional server-side fallback/adapter), OpenStreetMap Nominatim & Open-Meteo Geocoding, OpenFreeMap / OSM tiles, RainViewer radar |
| **Testing** | Vitest, Supertest, Testing Library, Playwright |

---

## System Architecture

```mermaid
flowchart LR
  User["Browser / Installed PWA"] -->|"REST + HMAC Device Auth"| API["Express API (/api/v1)"]
  User <-->|"IndexedDB Offline Cache"| SW["Workbox Service Worker"]
  API -->|"Cache-aside (TTL 5m-60m)"| Redis["Redis 7"]
  API -->|"Device, Prefs, Subs, History"| Mongo["MongoDB 7"]
  API -->|"Adapter Pattern"| Providers["Open-Meteo / OWM / Nominatim"]
  Worker["BullMQ Background Worker"] -->|"Repeatable Poll"| Redis
  Worker -->|"Clustered Fetch"| Providers
  Worker -->|"Evaluate Alerts"| Engine["@atmos/shared Intelligence Engine"]
  Worker -->|"VAPID Web Push"| PushSvc["Browser Push Services"]
  PushSvc -->|"OS Notification Tray / Lock Screen"| SW
```

---

## Core Workflows

### 1. GPS Monitoring Workflow
1. Check `'geolocation' in navigator` and `navigator.permissions.query({ name: 'geolocation' })`.
2. If already `'granted'`, automatically obtain initial fix via `getCurrentPosition()`; otherwise allow manual search or explicit **Enable Live Location** click.
3. While live tracking is enabled, `watchPosition()` feeds fixes into `evaluateSignificantMove`:
   - Rejects fixes with accuracy > `2500 m` (`low_accuracy`).
   - Enforces minimum `60 s` interval between API refreshes.
   - Refreshes environmental telemetry and evaluates alerts only when Haversine distance ≥ `500 m`.
4. Revalidates on `visibilitychange` when returning to the tab.

### 2. Environmental Decision Engine Workflow
1. Retrieve current conditions, hourly/daily forecast, and air-quality pollutants.
2. Compute AQI in the user's selected standard (`CPCB_IN` or `US_EPA`).
3. Compare current AQI category and rain windows against user thresholds, applying hysteresis for recovery alerts.
4. Filter by `cooldownMinutes`, `quietHours` (critical alerts bypass), and `dedupeKey` history.
5. Persist alert in `NotificationHistory` and dispatch Web Push if subscribed.

### 3. Web Push Notification Workflow
1. User clicks **Enable Smart Alerts** in `/alerts`.
2. Browser requests `Notification.requestPermission()`, retrieves `/api/v1/push/vapid-public-key`, and creates a `PushSubscription`.
3. Subscription keys (`endpoint`, `p256dh`, `auth`) are registered via `POST /api/v1/push/subscribe`.
4. Backend sends a genuine verification push notification (`POST /api/v1/push/test`).
5. Service worker (`apps/web/src/sw.ts`) invokes `self.registration.showNotification()` and handles `notificationclick` deep-linking.

---

## Database Structure

- **Devices (`devices`)**: `deviceId`, `tokenHash` (HMAC-SHA256), `lastKnownLocation` (`lat`, `lon`, `accuracy`, `locationName`, `source`, `updatedAt`), `monitoringConsent`, `monitoringStatus` (`active | paused | expired`), `lastAlertState`.
- **PushSubscriptions (`pushsubscriptions`)**: `deviceId`, `endpoint` (unique), `keys` (`p256dh`, `auth`), `status` (`active | invalid | expired`), `failureCount`, `lastDeliveryAttemptAt`.
- **Preferences (`preferences`)**: `deviceId`, `temperatureUnit`, `windSpeedUnit`, `aqiStandard`, `rainProbabilityThreshold`, `aqiAlertThreshold`, `enabledCategories`, `cooldownMinutes`, `quietHours`, `backgroundMonitoring` (`mode`, `expiryHours`), `savedLocations`, `theme`, `reducedMotion`.
- **NotificationHistory (`notificationhistories`)**: `deviceId`, `category`, `severity`, `title`, `message`, `sourceLabel`, `deepLink`, `locationName`, `environmentalSnapshot`, `dedupeKey`, `read`, `deliveryStatus`, `createdAt` (30-day TTL index).

---

## API Documentation

Base URL: `/api/v1`

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/health` | Public | Service & MongoDB health check |
| `GET` | `/weather/current` | Public | Current weather (`?city=` or `?lat=&lon=`) |
| `GET` | `/weather/forecast` | Public | Hourly (48h), daily (7d), and 15m precipitation |
| `GET` | `/air-quality` | Public | Pollutants + CPCB / US EPA AQI |
| `GET` | `/snapshot` | Public | Unified location + weather + forecast + AQI bundle |
| `GET` | `/map/grid` | Public | Modelled regional observation grid points |
| `GET` | `/locations/search` | Public | Forward geocoding city/area search (`?q=`) |
| `GET` | `/locations/reverse` | Public | Reverse geocoding (`?lat=&lon=`) |
| `GET` | `/recommendations` | Public | Recommendations, Daily Briefing, Activity Suitability |
| `POST` | `/devices/register` | Public | Issue anonymous `deviceId` & `deviceToken` |
| `PUT` | `/devices/location` | Device | Update authorised location & evaluate alerts |
| `DELETE` | `/devices/me` | Device | Permanently delete all stored device data |
| `GET` | `/preferences` | Device | Fetch device preferences & monitoring state |
| `PUT` | `/preferences` | Device | Update units, thresholds, quiet hours, saved places |
| `GET` | `/push/vapid-public-key` | Public | Public VAPID key for browser subscription |
| `POST` | `/push/subscribe` | Device | Store Web Push subscription |
| `DELETE` | `/push/unsubscribe` | Device | Remove Web Push subscription |
| `POST` | `/push/test` | Device | Trigger real test notification & push delivery |
| `GET` | `/notifications` | Device | Fetch notification history & unread count |
| `PATCH` | `/notifications/:id/read` | Device | Mark single notification read |
| `PATCH` | `/notifications/read-all` | Device | Mark all notifications read |
| `DELETE` | `/notifications/:id` | Device | Delete single notification |
| `DELETE` | `/notifications` | Device | Clear notification history |

Device-authenticated routes require `x-device-id` and `x-device-token` headers.

---

## Installation & Local Development

### Prerequisites
- Node.js `>= 20`
- Docker (or local MongoDB 7+ and Redis 7+)

### Setup

```bash
git clone https://github.com/Atharva-Dongre-AD/Weather-App.git
cd Weather-App
npm install
cp .env.example .env
npx web-push generate-vapid-keys --json
```

Populate `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `DEVICE_TOKEN_SECRET` inside `.env`.

Start backing services and run all workspaces (web, API server, background worker):

```bash
docker compose up -d
npm run dev
```

- Frontend: `http://localhost:5173`
- API Server: `http://localhost:4000/api/v1/health`

---

## Docker Setup

`docker-compose.yml` provisions `mongo:7` (`27017`) and `redis:7-alpine` (`6379`) with persistent volumes and health checks.

---

## Testing & Verification

```bash
# Type checking across all workspaces
npm run typecheck

# Linting
npm run lint

# Unit & Supertest API integration tests
npm run test

# Production builds (shared + server + web PWA)
npm run build

# End-to-end Playwright verification
npm run test:e2e
```

### Real-Device Web Push Verification Checklist
Automated Playwright tests verify simulated GPS overrides, AQI threshold triggers, and Web Push API integration in headless Chromium. Because headless environments cannot display OS lock-screen trays on physical phones:
1. Open the deployed HTTPS (or `localhost`) URL on Android Chrome, Windows Edge/Chrome, or macOS Safari/Chrome.
2. On iOS/iPadOS Safari, tap **Share → Add to Home Screen** first and launch from the Home Screen icon.
3. Navigate to **Alerts → Enable Smart Alerts** and approve OS notification permission.
4. Click **Send Test Notification**, minimize or close the browser tab, and confirm the OS notification banner appears.

---

## PWA Installation & Browser Compatibility

- **Desktop Chrome / Edge**: Click **Install ATMOS** in the top navigation bar or Settings page.
- **Android Chrome**: Tap **Install ATMOS** or browser menu → *Install app*.
- **iOS / iPadOS Safari (16.4+)**: Tap **Share → Add to Home Screen** (required by Apple for standalone Web Push).

---

## Deployment

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for Vercel frontend setup, always-on Node.js API & BullMQ worker hosting, MongoDB Atlas, and Redis configuration.

---

## Security, Privacy & Known Limitations

- **Exposed Legacy Key Notice**: Prior commit `7ddc588` in this repository's original static `script.js` exposed an OpenWeatherMap API key in client-side source. That key has been removed from the active ATMOS frontend; rotate/revoke it in the OpenWeatherMap dashboard. All provider keys in ATMOS remain strictly server-side.
- **Privacy**: Continuous GPS breadcrumbing is never stored. Users can pause live tracking, disable background monitoring, unsubscribe push endpoints, or delete all stored device data (`DELETE /api/v1/devices/me`) at any time.
- **Spatial Precision**: Open-Meteo / CAMS air-quality data represents regional atmospheric modelling (~11 km grid), clearly labelled in the UI.

---

## Future Scope

- **Native Mobile App (Capacitor / React Native)** for true OS-level background GPS geofencing when the app is terminated.
- **Community / Official CPCB Station Ground-Truth Ingestion** when regional open station feeds are configured.
- **Multi-device Sync** via optional passkey / OAuth account linking.
