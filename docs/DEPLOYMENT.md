# ATMOS Deployment Guide

## 1. Required Infrastructure

1. **Frontend (Static + PWA)**: Vercel (root directory `apps/web`, build command `npm run build` from root or workspace build, output `apps/web/dist`).
2. **API Server & Background Worker**: Always-on Node.js 20+ host (Render, Railway, Fly.io, or VPS/Docker) running:
   - `npm run start:server` (Express API)
   - `npm run start:worker` (BullMQ background monitoring worker)
   > **Note**: Serverless or free sleeping dynos are NOT suitable for the continuous BullMQ worker.
3. **Database**: MongoDB Atlas (MongoDB 7+).
4. **Queue & Cache**: Managed Redis (Redis 7+ / Upstash Redis with `maxRetriesPerRequest: null` support).

## 2. Production Environment Variables

Generate VAPID keys once:
```bash
npx web-push generate-vapid-keys --json
```

Configure on the **API + Worker host**:
- `NODE_ENV=production`
- `PORT=4000`
- `TRUST_PROXY=true`
- `CLIENT_ORIGIN=https://your-atmos-domain.vercel.app`
- `MONGODB_URI=mongodb+srv://...`
- `REDIS_URL=rediss://...`
- `DEVICE_TOKEN_SECRET=<64-char random hex>`
- `VAPID_PUBLIC_KEY=<generated>`
- `VAPID_PRIVATE_KEY=<generated>`
- `VAPID_SUBJECT=mailto:alerts@yourdomain.com`
- `OPENWEATHER_API_KEY=<optional rotated OpenWeather key>`

Configure on **Vercel Frontend**:
- `VITE_API_BASE_URL=https://api.yourdomain.com/api/v1`

## 3. HTTPS & Push Requirements

- Web Push and Service Workers require **HTTPS** in production (`localhost` is exempt for local testing).
- Ensure `apps/web/vercel.json` is applied so SPA routes resolve to `/index.html` and `/sw.js` is served with `Cache-Control: no-cache`.

## 4. Security Incident Note (Original Repo)

An earlier commit (`7ddc588`) exposed an OpenWeatherMap API key in `script.js`. Rotate/revoke that key immediately in the OpenWeatherMap dashboard; removing it from current files does not scrub Git history without rewriting commits.
