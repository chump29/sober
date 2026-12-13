<!-- cSpell: ignore porkbun -->

# TODO

- [ ] **[PWA](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps) (`vite-plugin-pwa`)** <sup>*2-4hrs [UI]*</sup>
- **Install & Vite Config (`vite.config.ts`):** Add `vite-plugin-pwa` with `registerType: "autoUpdate"` (or `"prompt"` for a Mantine update toast) and configure the Web App Manifest (`name`, `short_name`, `theme_color`, `background_color`, `display: "standalone"`).
- **Icons & Manifest Assets (`public/`):** Generate PNG app icons (`192x192`, `512x512`, and `maskable` icon) plus `apple-touch-icon` (`180x180`) from `sober.webp` and link them in `index.html` with `<meta name="theme-color">`.
- **Service Worker & API Routing (`workbox`):** Exclude `/api/*` from navigation fallbacks (`navigateFallbackDenylist: [/^\/api/]`) and set `/api/*` runtime caching to `NetworkOnly` so auth and substance data never serve stale cache.
- **Web Server Cache Headers (Nginx / Caddy):** Configure `Cache-Control: no-cache` on `sw.js` and `index.html` so browsers immediately detect new deployments, while keeping immutable caching on hashed `/assets/*`.
- **Verify Installability:** Test Lighthouse PWA checks, iOS Safari "Add to Home Screen", and offline app-shell loading.

---

- [ ] **Serene Craving Countdown (`3–5 min` Grounding Screen)** <sup>*1-2hrs [UI]*</sup>
- Full-screen dark overlay with a `3` or `5` minute countdown, slow fading breathing prompts (`4-4-4-4`), and a subtle **"End Early"** button.

---

## Research

- [ ] Domain *(for frontend/email)*
- `sobertracker.xyz` @ porkbun for $14.21/yr *($2.04/first year)*
- `sobertracker.date` @ cloudflare for $5.18/yr *($4.18/first year)*

---

- [ ] VPS *(for backend)*
- [Hetzner](https://www.hetzner.com/cloud/regular-performance/)
- [DigitalOcean](https://www.digitalocean.com/pricing/droplets)
- [Fly.io](https://docs.fly.io/about/pricing)
- [Railway](https://docs.railway.com/pricing/plans)
