<!-- cSpell: ignore porkbun,mysobertracker,tracksobriety,sobertrac,godaddy,iamsober,sobertrack -->

# TODO

- [ ] Separate code into more hooks/components

---

- [ ] **[PWA](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps) (`vite-plugin-pwa`)** <sup>_2-4hrs [UI]_</sup>
- **Install & Vite Config (`vite.config.ts`):** Add `vite-plugin-pwa` with `registerType: "autoUpdate"` (or `"prompt"` for a Mantine update toast) and configure the Web App Manifest (`name`, `short_name`, `theme_color`, `background_color`, `display: "standalone"`).
- **Icons & Manifest Assets (`public/`):** Generate PNG app icons (`192x192`, `512x512`, and `maskable` icon) plus `apple-touch-icon` (`180x180`) from `sober.webp` and link them in `index.html` with `<meta name="theme-color">`.
- **Service Worker & API Routing (`workbox`):** Exclude `/api/*` from navigation fallbacks (`navigateFallbackDenylist: [/^\/api/]`) and set `/api/*` runtime caching to `NetworkOnly` so auth and substance data never serve stale cache.
- **Web Server Cache Headers (Nginx / Caddy):** Configure `Cache-Control: no-cache` on `sw.js` and `index.html` so browsers immediately detect new deployments, while keeping immutable caching on hashed `/assets/*`.
- **Verify Installability:** Test Lighthouse PWA checks, iOS Safari "Add to Home Screen", and offline app-shell loading.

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
