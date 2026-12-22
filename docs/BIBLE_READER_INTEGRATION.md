# Embedding the Bible Reader in the church app

Goal: members open the Bible, reading plans and study tools inside the Perfecting Centre Church app. Reuse `bible-reader/` as is. Do not rewrite it in Angular.

## Architecture
- Church app (Angular PWA) at `https://DOMAIN/`, service worker scope `/`.
- Bible Reader (React + Vite) built to static files and served at `https://DOMAIN/bible/`, own service worker scope `/bible/`.
- Same origin, so one login, shared storage permissions and no CORS.
- Angular shows it in a full-height iframe on routes `/app/bible` (members) and `/bible` (public).

## Steps for the implementer
1. **Base path.** In `bible-reader/vite.config.ts` set `base: '/bible/'`. Search the code for absolute URLs that start with `/` (service worker registration `index.tsx`, `/ort/`, `/bibles/`, `/strongs/`, `/commentary/`, `/voices/`, `/piper/`, fonts, `manifest.json`, `precache-manifest.json`) and prefix them with `import.meta.env.BASE_URL`. In `public/service-worker.js` do the same and keep cache name `bible-reader-cache-v30` separate from Angular's.
2. **Service worker scope.** Register with `register(BASE_URL + 'service-worker.js', { scope: BASE_URL })`. Angular's `ngsw` must exclude `/bible/**` (add to `navigationUrls` with a `!/bible/**` rule) so the two workers do not fight.
3. **Embed mode.** Add `?embed=1` support in `App.tsx`: hide the install button, profile modal and the app header title; keep navigator, search, compare, study tools, plans, audio. Read `ref` (for example `PSA.23` or `JHN.3.16`) and `version` (for example `kjv`) from the URL to open that passage. Add `theme=light|dark` and `lang`.
4. **postMessage bridge** (origin checked, same origin only).
   - Reader to host: `{type:'bible:chapter', ref}`, `{type:'bible:progress', plan, day, done}`, `{type:'bible:share', ref, text}`, `{type:'bible:note', ref, text}`.
   - Host to reader: `{type:'bible:goto', ref, version}`, `{type:'bible:theme', theme}`.
   - The Angular `BibleEmbedComponent` forwards progress to `POST /api/v1/plans/:id/progress` so the church streak matches, and `bible:share` opens the church share sheet (WhatsApp link).
5. **Angular component.** `BibleEmbedComponent` renders `<iframe src="/bible/?embed=1&ref=...">` with `title="Bible"`, full height minus the tab bar, `allow="clipboard-write"`, `loading="lazy"`. It reads `?ref=` from its own route so other screens can deep link: Plan "Read the chapter" to `/app/bible?ref=PSA.23`, Sermon scriptures to `/app/bible?ref=1JN.4.16-21`, public Bible page to `/bible?ref=...`.
6. **Hosting.** Build: `cd bible-reader && npm ci && npm run build` then copy `dist/` to the web server under `/bible/`. On Vercel/Netlify/nginx add a fallback so `/bible/*` serves `/bible/index.html`. On the web build the voice (about 46 MB) is opt-in, so data cost stays low.
7. **Data and privacy.** The reader stores notes, highlights and journal on the device. Church journal (API) and reader notes are separate unless the bridge `bible:note` is wired. Say this in Settings. Church member data must never be sent to the reader.
8. **Reading plans.** The church plans (Psalms in 30 days etc.) come from the API. When the member taps Read, open the reader at that day's reference. The reader's own 8 plans stay available inside it.
9. **Native later.** The same `bible-reader` Capacitor projects (`android/`, `ios/`) can ship as a separate store app if the church ever wants one. The PWA embed needs none of that.

## Design mapping
| Church screen | Bible Reader behaviour |
|---|---|
| BibleReader (member) | Iframe full area, reader UI as is |
| Plan | "Read the chapter" deep link with `ref` |
| SermonPlayer, SermonDetail | Scripture chips deep link with `ref` |
| Bible (public) | Same iframe, read-only, no notes sync |
| Devotional | Verse deep link |
| Settings > Privacy | Note that reader notes stay on the device |

## Acceptance
- Opens at the right passage from each deep link, works offline after first load, theme follows the app, no double service worker issues (check DevTools > Application), progress reaches the API, keyboard and screen reader usable, Lighthouse PWA still passes.
