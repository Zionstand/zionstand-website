# Zionstand website

Static site plus a small Cloudflare Worker (forms and live product status), deployed as a Worker with static assets.

## Layout
- `site/pages/*.html` page bodies (first line sets title and description)
- `site/layout.html` shared header and footer
- `site/static/` CSS, JS, images (copied to `dist/`)
- `src/products.js` product list. Edit this to add products or change status.
- `src/worker.js` handles `/api/status`, `/api/contact`, `/api/subscribe`, `/api/academy`
- `scripts/build.mjs` builds `dist/`, sitemap, robots, security headers and WordPress redirects

## Run and deploy
```bash
npm install
npm run dev      # http://localhost:8787
npm run deploy   # needs `npx wrangler login`
```
After deploy: attach `zionstand.com` and `www.zionstand.com` as custom domains (Workers dashboard, or uncomment `routes` in `wrangler.jsonc`). Keep `staxis.zionstand.com` DNS untouched.

## Form delivery (pick one or both)
- Store: create a KV namespace, add the `LEADS` binding in `wrangler.jsonc`.
- Notify: `npx wrangler secret put LEAD_WEBHOOK` (URL that accepts the JSON, for example a Make or Zapier webhook).

## Cutover checklist
1. Deploy and test on the `*.workers.dev` URL.
2. Export anything you want to keep from WordPress (media library, users).
3. Switch DNS for the apex and `www` to the Worker custom domains. Old URLs redirect via `_redirects`.
4. Leave WordPress running for a week, then shut it down.

## LMS decision: subdomain
Host the LMS at `academy.zionstand.com` as a separate Worker, with the marketing page at `/academy/` on the main site.
- Logins, sessions and payments need different security headers, caching and deploy cadence than a static brochure site.
- The company already uses this pattern (`staxis.zionstand.com`).
- A separate Worker and D1 database can ship and fail independently, so the main site stays fast and always up.
- Revisit only if SEO for course pages becomes the priority; then expose the public catalog on the main domain and keep the learner app on the subdomain.

## Preview deploy without the assets API
`wrangler.preview.jsonc` + `scripts/embed.mjs` bundle the built site into one Worker (about 330 KB). Used when the static-assets upload is not available, for example behind a credential proxy:
```bash
npm run build && node scripts/embed.mjs && npx wrangler deploy -c wrangler.preview.jsonc
```
The production config remains `wrangler.jsonc` (static assets binding).
