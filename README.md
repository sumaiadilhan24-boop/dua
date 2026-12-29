# Dua App — দোয়া, নামাজ ও রমজান (Vercel-ready PWA)

A Bangla-first, mobile-first PWA: 116 authentic duas (Arabic + Bangla pronunciation + Bangla meaning + book reference), favourites, Dua of the Day, Daily Routine, Memorize mode, My Collections, Tasbih counter, prayer times with current/next countdown, Sahri/Iftar, **date-based Mark Namaz** with calendar and stats, Ramadan mode with fasting tracker and timetable, Hijri calendar, Qibla compass, weather, share-dua cards, Arabic TTS audio, backup import/export, BYOK AI-add, and prayer notifications including real Web Push for the installed PWA.

**No build step.** Static frontend in `public/` + Vercel serverless API routes in `api/`. Deploys on Vercel Hobby as-is.

## Run locally

```bash
npm install
npm start
# open http://localhost:3000
npm test   # automated checks
```

`npm start` serves `public/` and runs the `api/` handlers locally the same way Vercel does.

## Deploy to Vercel

### Option A — GitHub import (easiest)

1. Push this folder to a GitHub repository.
2. Go to [vercel.com/new](https://vercel.com/new), import the repository.
3. Framework Preset: **Other** (the included `vercel.json` already sets `framework: null`, no build command, output directory `public`).
4. Click **Deploy**. Done — the full app works immediately with **zero environment variables**.

### Option B — Vercel CLI

```bash
npm i -g vercel
cd dua-app-vercel
vercel          # preview deploy
vercel --prod   # production deploy
```

## Environment variables (only for closed-app Web Push)

The app, prayer times, weather, namaz tracker, backup and BYOK AI-add need **no env vars**. Env vars are only for prayer notifications that arrive when the app is closed:

| Variable | Purpose |
| --- | --- |
| `VAPID_PUBLIC_KEY` | Web Push public key (safe to expose; served via `/api/push/config`) |
| `VAPID_PRIVATE_KEY` | Web Push private key (server only, never commit) |
| `VAPID_SUBJECT` | `mailto:you@example.com` or your site URL |
| `UPSTASH_REDIS_REST_URL` | Upstash Redis REST URL (subscription storage) |
| `UPSTASH_REDIS_REST_TOKEN` | Upstash Redis REST token |
| `CRON_SECRET` | Long random secret protecting `/api/push/cron` |

Copy `.env.example` for reference. In Vercel: **Project → Settings → Environment Variables**, add each one, then redeploy.

### 1. Generate VAPID keys

```bash
npx web-push generate-vapid-keys
```

Put the public/private keys in `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY`, and your email in `VAPID_SUBJECT` (e.g. `mailto:you@example.com`).

### 2. Upstash Redis (free tier is enough)

1. Create a free database at [upstash.com](https://upstash.com) (Redis).
2. Copy the **REST URL** and **REST TOKEN** into `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`.

Subscriptions are stored as `dua:push:sub:<hash>` with an index set; sent-notification dedupe keys expire after 2 days. Expired subscriptions (404/410) are removed automatically.

### 3. Trigger `/api/push/cron` every minute

The default `vercel.json` intentionally has **no cron**, because every-minute cron is not available on Vercel Hobby and would fail the deploy. Pick one:

**Vercel Pro** — add to `vercel.json`:

```json
"crons": [{ "path": "/api/push/cron", "schedule": "* * * * *" }]
```

Vercel sends `Authorization: Bearer <CRON_SECRET>` automatically when `CRON_SECRET` is set.

**External scheduler (Hobby-friendly)** — e.g. [cron-job.org](https://cron-job.org) free plan:

- URL: `https://YOUR-DOMAIN/api/push/cron`
- Schedule: every 1 minute
- Header: `Authorization: Bearer YOUR_CRON_SECRET`

**GitHub Actions** — a workflow with `cron: "* * * * *"` that `curl`s the endpoint with the secret header. Note: GitHub Actions schedules have a 5-minute minimum in practice and are often delayed several minutes, so notifications may arrive late. cron-job.org or Vercel Pro is more punctual.

The cron endpoint computes each subscriber's due notifications from their stored timezone, approximate location, calculation method/madhab and notification settings (AlAdhan timings), dedupes sends, and removes expired subscriptions. Exact minute timing depends on your scheduler; a 4-minute catch-up window plus dedupe prevents both misses and duplicates.

## BYOK AI-add (bring your own key)

- Normal app features work with **no API key at all**.
- In **Settings**, each user adds their **own** Gemini key (recommended — free tier from [Google AI Studio](https://aistudio.google.com/apikey)) or OpenAI key. The app owner's key is not in the app, so nobody can spend it.
- Default storage is **session-only** (safer). "Remember on this device" stores the key in that device's browser storage (IndexedDB) — never use it on a shared device.
- When adding a dua, the key is sent over HTTPS to `/api/ai-add`, forwarded to the provider for that single request, and **never stored or logged** on the server. The model must return structured JSON with a verifiable Qur'an/hadith reference; otherwise the app asks for more detail instead of inventing. The user previews before saving, and the new dua stays only on their device.
- Keys are masked in the UI, can be tested/removed, and are **never included in backups**.

## Data & privacy model

- Built-in duas: `public/data/duas.json` (116 duas, stable slugs, cross-listed categories via `alsoCategories`). To add official duas, edit this JSON and redeploy.
- User data (favourites, custom/AI duas, collections/notes, routine, memorize, fasting, date-based namaz marks, settings) lives in **IndexedDB** on the user's device (localStorage fallback). No account, no database.
- Backup export/import is a versioned JSON file with preview, validation, duplicate-safe merge, and keep/replace choice for conflicting namaz marks. Location is included only if the user ticks it. API keys are never exported.
- Prayer times: AlAdhan API. Weather/geocoding: Open-Meteo. Last prayer/weather responses are cached on-device and clearly labelled when shown offline.
- Web Push (only if the user enables it): the server stores the push endpoint/keys, timezone, approximate location (rounded to ~100 m), calculation settings and notification preferences. Nothing else. Disabling push deletes the server copy.

## PWA install

- Android/Chrome: open the site → **Install app** prompt, or browser menu → *Add to Home Screen*.
- iPhone/iPad: Safari → Share → **Add to Home Screen**. Push notifications require the home-screen app on **iOS 16.4+**.
- The service worker caches the app shell, `duas.json`, icons and fonts, so duas, tracker and settings work offline. An update banner appears when a new version is deployed.

## Project structure

```
public/
  index.html            app shell
  css/styles.css        mobile-first styles (dark mode, font scaling)
  js/app.js             all views + local-first state
  data/duas.json        116 built-in duas
  manifest.webmanifest  PWA manifest + shortcuts
  sw.js                 service worker (offline cache + push handlers)
  icons/                logo, favicon, 192/512 + maskable icons
api/
  ai-add.js             BYOK Gemini/OpenAI proxy (key never stored/logged)
  push/config.js        public VAPID key + configured status
  push/subscribe.js     save push subscription (Upstash)
  push/unsubscribe.js   remove push subscription
  push/cron.js          send due prayer notifications (CRON_SECRET)
  _lib/                 shared helpers (not routes)
scripts/dev-server.js   local server emulating Vercel routing
tests/run-tests.js      automated checks (npm test)
vercel.json             static output + headers (no cron by default)
.env.example            push-only env vars
```

## Limitations (honest)

- **Notification timing** depends on the scheduler you choose (see above). Open-app reminders work without any server setup.
- **iOS push** requires installing to the Home Screen (iOS 16.4+); Safari tabs cannot receive push.
- **Arabic TTS** uses the device voice; quality/availability varies. It is labelled as TTS, not recorded recitation.
- **Qibla compass** needs a device magnetometer and permission; the bearing in degrees always works as fallback.
- **Hijri dates** use the Umm al-Qura calendar and may differ by a day from local moon-sighting announcements — follow your local announcement for Ramadan/Eid.
- AI-add depends on the user's provider key/quota and model accuracy; source verification is enforced by prompt + validation + preview, but users should still check references.

## License / content note

Dua texts are from the Qur'an and well-known hadith collections with references shown in-app. Verify references on Quran.com / Sunnah.com (linked from each dua).
