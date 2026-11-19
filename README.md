# Zionstand

Two Cloudflare Workers in one repo.

| | Main site | Academy (LMS) |
|---|---|---|
| URL | https://zionstand.com | https://academy.zionstand.com |
| Worker | `zionstand-website` | `zionstand-academy` |
| Code | `src/`, `site/`, `scripts/` | `apps/academy/` |
| Database | D1 `zionstand-site` | D1 `zionstand-academy` |
| Other | R2 `zionstand-media`, KV `zionstand-leads` | none |

Shared code (login, passwords, sessions, markdown, HTML escaping) lives in `shared/`.

## Main site

- Pages are written in `site/pages/*.html` and wrapped by `site/layout.html`. `npm run build` renders them into `src/generated/site.js` (not committed) and copies images, CSS and JS into `dist/`.
- The Worker renders every page itself so admin edits apply on the server (no flash, no layout shift).
- `src/products.js` is the product list (STAXIS, SiteStand, Academy). Edit it to add a product or change a status. Live products are health-checked by `/api/status`.
- Any element marked `data-cms="key"` (text), `data-cms-href="key"` (link) or `data-cms-count="key"` (number) becomes editable in the admin under **Site content**. The built-in text is the fallback, so if the database is down the page still renders.

### Admin: https://zionstand.com/admin/
- **Blog posts**: write in Markdown with live preview, upload images, save as draft or publish. The newest three appear on the home page, all on `/insights/`. RSS at `/insights/rss.xml`; the sitemap updates automatically.
- **Site content**: edit home page, contact details, footer and product card text. Clear a box to restore the original.
- **Media**, **Team** (invite admins or editors with a one-time link), **My account**.
- Layout, photos and new sections are changed in code.

## Academy (LMS)

Learners: sign up free, enrol in free courses, watch video and read text lessons, mark lessons complete, see progress. Staff at `/admin/`: create courses, modules and lessons, set price (0 is free), mark lessons as free previews, grant access to paid courses by email, create invite and password-reset links.

Not built yet: online payment (Paystack or Flutterwave), certificates, and emailed password resets and verification (they need a sending key). Until then paid access is granted manually and reset links are shared by an admin.

Video links: YouTube, Vimeo, Cloudflare Stream, or a direct `.mp4` link.

## Run locally
```bash
npm install
npm run build
npx wrangler d1 execute zionstand-site --local --file migrations/site/0001_init.sql -c wrangler.jsonc
npx wrangler dev -c wrangler.jsonc                    # main site on :8787
cd apps/academy && npx wrangler d1 execute zionstand-academy --local --file migrations/0001_init.sql -c wrangler.jsonc
cd apps/academy && npx wrangler dev -c wrangler.jsonc  # academy on :8787/8788
```

## Deploy
```bash
npm run build && node scripts/embed.mjs && npx wrangler deploy -c wrangler.preview.jsonc   # main site (what is live)
cd apps/academy && npx wrangler deploy                                                      # academy
```
`wrangler.jsonc` is the standard static-assets configuration for the main site. `wrangler.preview.jsonc` bundles the assets into the Worker instead, which is what runs on zionstand.com today. Both must list the same bindings. D1 migrations are in `migrations/site/` and `apps/academy/migrations/`.

## Backups
`docs/dns-backup-2026-11-16.json` holds the DNS records from before the move from WordPress.

## Form delivery
Contact, newsletter and Academy-waitlist submissions are stored in KV `zionstand-leads`. To also forward them, set a webhook: `npx wrangler secret put LEAD_WEBHOOK`.
