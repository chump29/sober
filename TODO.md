<!-- cSpell: ignore porkbun,mysobertracker,tracksobriety,sobertrac,godaddy,iamsober,sobertrack,timberio,jsonline,structlog,polyfactory,gotify -->

# TODO

### Progressive Web App (`vite-plugin-pwa`)

- **Docs / Repos:**
  - vite-plugin-pwa: https://vite-pwa-org.netlify.app/
  - MDN PWA Docs: https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps
- **Goal:** Ship an installable, standalone mobile and desktop app with fast offline shell loading while keeping `/api` and `/version` responses strictly live.
- **Tasks:**
  - [ ] Configure `vite-plugin-pwa` in `vite.config.ts` (`registerType: "autoUpdate"` or `"prompt"` with a Mantine toast) and define the Web App Manifest (`name`, `short_name`, `theme_color`, `background_color`, `display: "standalone"`).
  - [ ] Generate PNG icons (`192x192`, `512x512`, `maskable`, and `180x180` `apple-touch-icon`) in `public/` from `sober.webp` and link them in `index.html` with `<meta name="theme-color">`.
  - [ ] Exclude `/api/*` and `/version` from Workbox navigation fallbacks (`navigateFallbackDenylist`) and enforce `NetworkOnly` runtime caching so auth and sobriety data never serve stale responses.
  - [ ] Add `location = /sw.js { add_header Cache-Control "no-cache"; }` to your Nginx config so deployments update immediately without breaking immutable `/assets/*` caching.
  - [ ] Verify installability, service worker updates, and offline shell behavior via Lighthouse and iOS Safari "Add to Home Screen".
  - [ ] Use changelog modal after update (first login?)

### Centralized Logging (`VictoriaLogs` + `Vector`)

- **Docs / Repos:**
  - VictoriaLogs: https://victoriametrics.com/products/victorialogs/
  - Vector: https://vector.dev
- **Goal:** Self-host persistent, searchable centralized logging across all Docker containers (similar to AWS CloudWatch / Azure Log Analytics) without high RAM overhead, complementing live tailing in Dozzle.
- **Tasks:**
  - [ ] Add `victoriametrics/victoria-logs` and `timberio/vector` services to your infrastructure `docker-compose.yml` with a persistent volume for log storage.
  - [ ] Mount `/var/run/docker.sock` (read-only) into Vector and configure a `docker_logs` source to collect stdout/stderr from all running containers.
  - [ ] Configure Vector transforms to parse JSON log payloads and tag logs by container/compose service name and log level.
  - [ ] Route processed logs from Vector to VictoriaLogs' HTTP ingestion endpoint (`/insert/jsonline`) and verify querying via the VictoriaLogs web UI (`LogsQL`).
  - [ ] _(Optional)_ Add `structlog` to the backend to emit structured JSON logs in production for richer field-level filtering in VictoriaLogs.

### Notifications (`apprise`)

- **Docs / Repo:** https://github.com/caronc/apprise
- **Goal:** Add unified self-hosted notification support (email, Discord, Telegram, ntfy, Gotify, etc.) so users or admins can optionally receive alerts on milestones, security events, or account actions without maintaining per-provider integrations.
- **Tasks:**
  - [ ] Add `apprise` to `dependencies` in `pyproject.toml` (`uv add apprise`).
  - [ ] Add optional `APPRISE_URLS` setting to `pydantic-settings` config (supporting comma-separated notification URLs).
  - [ ] Create an async notification helper wrapper around `apprise.Apprise().async_notify(...)`.
  - [ ] Wire non-blocking notification dispatch into FastAPI `BackgroundTasks` for relevant events (e.g., login alerts or optional milestone notifications).
  - [ ] Add unit tests mocking `Apprise.async_notify` to verify payload formatting and graceful failure handling.

### Share Milestone (`navigator.share` + Backend Mailjet)

- **Docs / Repo:** https://developer.mozilla.org/en-US/docs/Web/API/Navigator/share
- **Goal:** Let users share achieved milestones or AA coin summaries with a sponsor, friend, or support contact via native mobile/desktop sharing, clipboard copy, or an optional backend-dispatched email using the existing Mailjet integration.
- **Tasks:**
  - [ ] Add a `POST /share/milestone` endpoint on the backend (rate-limited and validated via Pydantic) that sends a formatted milestone summary email using the existing Mailjet client.
  - [ ] Add a **"Share Milestone"** button in `Coin.tsx` and/or `Milestones.tsx` using `navigator.share?.()` with an automatic `navigator.clipboard.writeText()` + Mantine notification fallback when Web Share is unavailable.
  - [ ] Add an optional **"Email to Sponsor / Friend"** modal flow wired to `POST /share/milestone` with `vibrate(Pattern.Medium)` feedback on success.
  - [ ] Add backend unit tests (mocking Mailjet dispatch and rate limits) and frontend tests (mocking `navigator.share` / `navigator.clipboard` and the share API call).

---

## Research

- [ ] Domain _(for frontend/email)_
- `sobertracker.xyz` @ porkbun for $14.21/yr _($2.04/first year)_
- `sobertracker.date`<sup>1</sup> @ cloudflare for $5.18/yr _($4.18/first year)_
- `mysobertracker.com` @ cloudflare for $11.17/yr
- `tracksobriety.com` @ cloudflare for $11.17/yr
- `tracksobriety.date` @ cloudflare for $5.18/yr _($4.18/first year)_
- `sobertrac.kr` @ godaddy for $21.99/yr
- `iamsober.today`<sup>1</sup> @ porkbun for $26.26/yr _($2.57/first year)_
- `sobertrack.me` @ cloudflare for $16.56/yr

###### <sup>1</sup> Favorite

---

- [ ] VPS _(for backend)_
- [Hetzner](https://www.hetzner.com/cloud/regular-performance/)
- [DigitalOcean](https://www.digitalocean.com/pricing/droplets)
- [Fly.io](https://docs.fly.io/about/pricing)
- [Railway](https://docs.railway.com/pricing/plans)
