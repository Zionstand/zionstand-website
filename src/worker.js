import { PRODUCTS } from "./products.js";
import { REDIRECTS, PAGES } from "./generated/site.js";
import { handleAdmin } from "./cms/admin.js";
import { handleBlog, sitemap } from "./cms/blog.js";
import { servePage, notFound } from "./cms/render.js";
import { registerWorkshop, workshopCalendar } from "./workshop.js";

const json = (data, status = 200, extra = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store", ...extra },
  });

async function checkProduct(p) {
  const t0 = Date.now();
  try {
    const r = await fetch(p.check, { method: "GET", redirect: "follow", signal: AbortSignal.timeout(6000), headers: { "user-agent": "ZionstandStatus/1.0" } });
    const ms = Date.now() - t0;
    const status = r.status >= 500 ? "down" : ms > 3000 ? "degraded" : "operational";
    return { id: p.id, status, ms, code: r.status };
  } catch {
    return { id: p.id, status: "down", ms: null, code: 0 };
  }
}

async function status(request, ctx) {
  const cache = caches.default;
  const key = new Request(new URL("/api/status", request.url).toString());
  const hit = await cache.match(key);
  if (hit) return hit;
  const live = PRODUCTS.filter((p) => p.state === "live");
  const results = await Promise.all(live.map(checkProduct));
  const res = json({ checkedAt: new Date().toISOString(), products: results }, 200, { "cache-control": "public, max-age=60" });
  ctx.waitUntil(cache.put(key, res.clone()));
  return res;
}

const clean = (v, n) => String(v ?? "").trim().slice(0, n);
const emailOk = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);

async function lead(request, env, kind) {
  let body;
  try { body = await request.json(); } catch { return json({ ok: false, error: "Invalid request." }, 400); }
  if (body.website) return json({ ok: true }); // honeypot
  const email = clean(body.email, 200);
  if (!emailOk(email)) return json({ ok: false, error: "Please enter a valid email address." }, 400);
  const rec = {
    kind,
    email,
    name: clean(body.name, 120),
    company: clean(body.company, 160),
    interest: clean(body.interest, 120),
    message: clean(body.message, 4000),
    at: new Date().toISOString(),
  };
  if (kind === "contact" && !rec.message) return json({ ok: false, error: "Please add a message." }, 400);
  if (env.LEADS) await env.LEADS.put(`${kind}:${rec.at}:${crypto.randomUUID()}`, JSON.stringify(rec));
  if (env.LEAD_WEBHOOK) {
    const r = await fetch(env.LEAD_WEBHOOK, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(rec) });
    if (!r.ok && !env.LEADS) return json({ ok: false, error: "We could not send that. Please email info@zionstand.com." }, 502);
  } else if (!env.LEADS) {
    console.log("lead (no storage configured)", JSON.stringify(rec));
  }
  return json({ ok: true });
}

async function media(env, key) {
  if (!env.MEDIA || !/^\d{4}\/[\w-]+\.(png|jpg|gif|webp)$/.test(key)) return new Response("Not found", { status: 404 });
  const o = await env.MEDIA.get(key);
  if (!o) return new Response("Not found", { status: 404 });
  return new Response(o.body, {
    headers: {
      "content-type": o.httpMetadata?.contentType || "application/octet-stream",
      "cache-control": "public, max-age=31536000, immutable",
      etag: o.httpEtag,
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'",
    },
  });
}

const ROBOTS = "User-agent: *\nAllow: /\nDisallow: /admin/\nSitemap: https://zionstand.com/sitemap.xml\n";

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const p = url.pathname;

    if (p.startsWith("/api/")) {
      if (p === "/api/status" && request.method === "GET") return status(request, ctx);
      if (request.method === "POST") {
        if (p === "/api/contact") return lead(request, env, "contact");
        if (p === "/api/subscribe") return lead(request, env, "newsletter");
        if (p === "/api/academy") return lead(request, env, "academy");
        if (p === "/api/workshop") return registerWorkshop(request, env);
      }
      return json({ ok: false, error: "Not found" }, 404);
    }

    if (p === "/admin" || p.startsWith("/admin/")) return handleAdmin(request, env, url);
    if (p.startsWith("/media/")) return media(env, p.slice(7));
    if (p === "/insights" || p.startsWith("/insights/")) return handleBlog(request, env, url);
    if (p === "/sitemap.xml") return sitemap(env);
    if (p === "/workshop/calendar.ics") return workshopCalendar(env);
    if (p === "/robots.txt") return new Response(ROBOTS, { headers: { "content-type": "text/plain", "cache-control": "public, max-age=3600" } });

    const target = REDIRECTS[p] || REDIRECTS[p.endsWith("/") ? p : p + "/"];
    if (target) return new Response(null, { status: 301, headers: { location: target } });

    if (PAGES[p]) return servePage(env, p);
    if (!p.endsWith("/") && PAGES[p + "/"]) return new Response(null, { status: 301, headers: { location: p + "/" + url.search } });

    const res = await env.ASSETS.fetch(request);
    return res.status === 404 ? notFound(env) : res;
  },
};
