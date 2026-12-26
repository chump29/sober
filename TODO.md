<!-- cSpell: ignore porkbun,mysobertracker,tracksobriety,sobertrac,godaddy,iamsober,sobertrack,timberio,jsonline,structlog,polyfactory,gotify -->

# TODO

### Progressive Web App (`vite-plugin-pwa`)

- **Docs / Repos:**
  - vite-plugin-pwa: https://netlify.app
  - MDN PWA Docs: https://mozilla.org
- **Goal:** Ship an installable, standalone mobile and desktop app with fast offline shell loading while keeping `/api` and `/version` responses strictly live.
- **Tasks:**
  - [ ] Configure `vite-plugin-pwa` in `vite.config.ts` (`registerType: "autoUpdate"` or `"prompt"` with a Mantine toast) and define the Web App Manifest (`name`, `short_name`, `theme_color`, `background_color`, `display: "standalone"`).
  - [ ] Generate PNG icons (`192x192`, `512x512`, `maskable`, and `180x180` `apple-touch-icon`) in `public/` from `sober.webp` and link them in `index.html` with `<meta name="theme-color">`.
  - [ ] Exclude `/api/*` and `/version` from Workbox navigation fallbacks (`navigateFallbackDenylist`) and enforce `NetworkOnly` runtime caching so auth and sobriety data never serve stale responses.
  - [ ] Add `location = /sw.js { add_header Cache-Control "no-cache"; }` to your Nginx config so deployments update immediately without breaking immutable `/assets/*` caching.
  - [ ] Verify installability, service worker updates, and offline shell behavior via Lighthouse and iOS Safari "Add to Home Screen".

### Centralized Logging (`VictoriaLogs` + `Vector`)

- **Docs / Repos:**
  - VictoriaLogs: https://victoriametrics.com
  - Vector: https://vector.dev
- **Goal:** Self-host persistent, searchable centralized logging across all Docker containers (similar to AWS CloudWatch / Azure Log Analytics) without high RAM overhead, complementing live tailing in Dozzle.
- **Tasks:**
  - [ ] Add `victoriametrics/victoria-logs` and `timberio/vector` services to your infrastructure `docker-compose.yml` with a persistent volume for log storage.
  - [ ] Mount `/var/run/docker.sock` (read-only) into Vector and configure a `docker_logs` source to collect stdout/stderr from all running containers.
  - [ ] Configure Vector transforms to parse JSON log payloads and tag logs by container/compose service name and log level.
  - [ ] Route processed logs from Vector to VictoriaLogs' HTTP ingestion endpoint (`/insert/jsonline`) and verify querying via the VictoriaLogs web UI (`LogsQL`).
  - [ ] _(Optional)_ Add `structlog` to the backend to emit structured JSON logs in production for richer field-level filtering in VictoriaLogs.

### Notifications (`apprise`)

- **Docs / Repo:** https://github.com
- **Goal:** Add unified self-hosted notification support (email, Discord, Telegram, ntfy, Gotify, etc.) so users or admins can optionally receive alerts on milestones, security events, or account actions without maintaining per-provider integrations.
- **Tasks:**
  - [ ] Add `apprise` to `dependencies` in `pyproject.toml` (`uv add apprise`).
  - [ ] Add optional `APPRISE_URLS` setting to `pydantic-settings` config (supporting comma-separated notification URLs).
  - [ ] Create an async notification helper wrapper around `apprise.Apprise().async_notify(...)`.
  - [ ] Wire non-blocking notification dispatch into FastAPI `BackgroundTasks` for relevant events (e.g., login alerts or optional milestone notifications).
  - [ ] Add unit tests mocking `Apprise.async_notify` to verify payload formatting and graceful failure handling.

### Test Data Generation (`polyfactory`)

- **Docs / Repo:** https://polyfactory.litestar.dev/latest/
- **Goal:** Replace manual test payload/model construction with declarative factories backed by `mimesis` to reduce boilerplate and make tests resilient to future schema changes.
- **Tasks:**
  - [ ] Add `polyfactory` to the `dev` dependency group in `pyproject.toml` (`uv add --dev polyfactory`).
  - [ ] Create `tests/factories.py` with `ModelFactory` (Pydantic request/response schemas) and `SQLAlchemyFactory` (DB models) subclasses.
  - [ ] Refactor existing test fixtures to use `.build()` / `.batch()` instead of hardcoded dictionaries or model constructors.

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
