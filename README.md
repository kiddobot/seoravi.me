# seoravi.me

Website for Ravi Chaurasia's SEO services: services, booking form (opens an email to ravichaurasia@seoravi.me) and a free SEO site audit tool that shows Google Lighthouse scores only (SEO, Performance, Accessibility, Best Practices). Fixes are requested by email.

Plain static site, no build step: `index.html`, `style.css`, `app.js`, `config.js`.

## Settings
Edit `config.js`:
- `EMAIL` – where bookings and fix requests go.
- `PSI_API_KEY` – free Google PageSpeed Insights API key (recommended, the public quota runs out fast). Restrict it to the referrer `https://seoravi.me/*`.

## Deploy (GitHub Pages)
1. Repo Settings → Pages → Source: Deploy from a branch → `main` / root.
2. Custom domain: `seoravi.me` (the `CNAME` file is already here) → Enforce HTTPS.
3. DNS on Namecheap: A records for `@` → 185.199.108.153, 185.199.109.153, 185.199.110.153, 185.199.111.153, and CNAME `www` → `kiddobot.github.io`.
