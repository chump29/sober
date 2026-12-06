<!-- cSpell: ignore sobertracker,samhsa,porkbun -->

# TODO

- [ ] **[PWA](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps) (`vite-plugin-pwa`)** <sup>*2-4hrs [UI]*</sup>
- **Install & Vite Config (`vite.config.ts`):** Add `vite-plugin-pwa` with `registerType: "autoUpdate"` (or `"prompt"` for a Mantine update toast) and configure the Web App Manifest (`name`, `short_name`, `theme_color`, `background_color`, `display: "standalone"`).
- **Icons & Manifest Assets (`public/`):** Generate PNG app icons (`192x192`, `512x512`, and `maskable` icon) plus `apple-touch-icon` (`180x180`) from `sober.webp` and link them in `index.html` with `<meta name="theme-color">`.
- **Service Worker & API Routing (`workbox`):** Exclude `/api/*` from navigation fallbacks (`navigateFallbackDenylist: [/^\/api/]`) and set `/api/*` runtime caching to `NetworkOnly` so auth and substance data never serve stale cache.
- **Web Server Cache Headers (Nginx / Caddy):** Configure `Cache-Control: no-cache` on `sw.js` and `index.html` so browsers immediately detect new deployments, while keeping immutable caching on hashed `/assets/*`.
- **Verify Installability:** Test Lighthouse PWA checks, iOS Safari "Add to Home Screen", and offline app-shell loading.


---

- [ ] **Streak History & Best Streak** <sup>*4-6hrs [UI/API/DB]*</sup>
- **Backend (`Streak` table):** Add `Streak` model (`substance` FK, `start_date`, `end_date` nullable for active streak) and migrate existing `Substance.start_date` records on startup.
- **Backend (`POST /api/substances/{id}/reset`):** Close the active streak (`end_date = now`) and create a new active streak (`start_date = now`, `end_date = null`), keeping `PATCH` for typo edits to `start_date`.
- **Backend (`GET /api/substances`):** Keep returning active `start_date` for compatibility, plus `best_streak_days`, `total_sober_days`, and `streaks[]`.
- **Frontend (`Substances`):** Add a "Reset Streak" action (separate from editing `start_date`) with confirmation modal and optional streak history view.
- **Frontend (`Milestones`):** Display a "Best Streak" badge when `best_streak_days > current_days` (and optionally distinguish previously unlocked milestones from current-streak milestones).

---

- [ ] **Avatar Customization (`landscape` + Shuffle Seed)** <sup>*2-3hrs [UI/API/DB]*</sup>
- **Frontend (`UserAvatar.tsx`):** Switch DiceBear style to `landscape` (with `animation: true` and theme-matched `backgroundColor` palette) and overlay the user's first initial with high contrast.
- **Backend (`User` model & `PATCH /api/user`):** Add optional `avatar_seed` field (defaulting to `user.name` when `null`).
- **Frontend (`Settings.tsx`):** Add a live avatar preview and a **"Shuffle Avatar"** button that generates a new random seed and saves it to the user profile.

---

- [x] **Milestone Confetti (`canvas-confetti`)** <sup>*1-2hrs [UI/API/DB]*</sup>
- Track `User.last_visited` (return previous timestamp on `GET /api/user`, then update to `now`).
- Trigger subtle theme-colored confetti on app load if `now >= milestoneDate && milestoneDate > previousLastVisited` (respecting `prefers-reduced-motion`).

---

- [ ] **Crisis & Support Helpline Popup (`tel:` links)** <sup>*30mins [UI]*</sup>
- Add a subtle **"Get Support"** button (accessible logged in or out) opening a modal with clickable `tel:` / `sms:` links and visible numbers for **988** (Suicide & Crisis Lifeline), **SAMHSA** (`1-800-662-4357`), and **Crisis Text Line** (`741741`).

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
