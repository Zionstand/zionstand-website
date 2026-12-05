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

Checkpoints and progress (migration `0003_learning.sql`):
- **Quizzes and assignments.** Each module can have a checkpoint, edited from the course page (Checkpoint button on each module). Quizzes use a plain text format: `?` question, `-` wrong option, `*` correct option, `>` explanation. Learners can retake a quiz; the best score counts against the pass mark (default 70%). Assignments take a written answer and an optional https link.
- **Completion and certificates.** A course is complete when every lesson is marked done, every quiz is passed and every assignment is submitted. The certificate is issued automatically and has a public verification page at `/certificates/ZA-XXXXXXXXXX`, printable to PDF.
- **Admin.** **Progress** lists each course's learners, started and completed counts; open a course to see every learner's lessons, quiz scores, assignments, last activity and certificate, or download it as CSV. **Reviews** lists submitted assignments: mark passed, or send back with feedback (that holds the certificate until they resubmit).

Not built yet: emailed password resets and verification (they need a sending key). Until then reset links are shared by an admin.

### Payments (Paystack)
Paid courses use Paystack's hosted checkout (card, bank transfer, USSD) in naira. Until the key below is added, paid courses show "Request access" and admins grant access by hand.

1. In Paystack, copy the **secret key** (start with the test key, `sk_test_...`).
2. In Cloudflare: Workers & Pages, `zionstand-academy`, Settings, Variables and Secrets, add a **Secret** named `PAYSTACK_SECRET_KEY`. Never put it in the repo or in chat.
3. In Paystack: Settings, API Keys & Webhooks, set the **Webhook URL** to `https://academy.zionstand.com/webhooks/paystack`.
4. Make a test purchase with a Paystack test card. The admin Overview shows **TEST mode** or **LIVE**; swap in the `sk_live_...` key to go live.

How it works: checkout creates an order (price taken from the database, in kobo), sends the buyer to Paystack, and access is granted only after the payment is verified with Paystack (on the return page) or by a signed webhook (HMAC-SHA512). The amount and currency must match the order. Granting access is atomic and safe to repeat. Orders are kept even if a course or student is deleted. Refunds are made in the Paystack dashboard; then use Remove access on the course page. The admin **Orders** tab lists every payment.

Local testing without Paystack: put `PAYSTACK_SECRET_KEY=sk_test_x` and `PAYSTACK_API=http://localhost:9999` in `apps/academy/.dev.vars` (git-ignored) and run a mock server on that port.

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

## Free workshop registration
The page `/workshop/` takes registrations for the current free workshop (set in `src/workshop.js`, `EVENT`). Registrations go into D1 table `event_registrations` (one per email per event; registering again updates the row). Staff see them under **Workshop** in the admin and can download a CSV.

1. Apply the migration once: `npx wrangler d1 execute zionstand-site --remote --file migrations/site/0003_workshop.sql -c wrangler.jsonc`
2. Optional: add a variable `WORKSHOP_JOIN_URL` (the Zoom link, https only). Registrants then see the link after signing up, and it goes into the calendar invite at `/workshop/calendar.ics`, which carries reminders 1 day and 1 hour before. Without it, the invite says the link will follow by email.
3. Optional: `LEAD_WEBHOOK` also receives each registration as JSON (`kind: "workshop"`), so an automation can send confirmation and reminder emails. The site itself sends no email.

Registration closes at the end of the event (`EVENT.closesAt`). Link to the page with `?src=instagram` (or any tag) to see which channel brought each registration in the CSV.
