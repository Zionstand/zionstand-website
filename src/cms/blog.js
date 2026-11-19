// Public blog: /insights/, /insights/<slug>/, RSS and sitemap. Rendered on the server from D1.
import { esc, fmtDate } from "../../shared/html.js";
import { renderMarkdown, readingMinutes } from "../../shared/markdown.js";
import { serveShell, postCard, notFound } from "./render.js";
import { STATIC_URLS } from "../generated/site.js";

const SITE = "https://zionstand.com";
const abs = (u) => (/^https?:\/\//i.test(u) ? u : SITE + (u.startsWith("/") ? "" : "/") + u);

async function published(env, limit = 100) {
  const { results } = await env.DB.prepare(
    "SELECT id, slug, title, excerpt, cover, tags, author, body_md, published_at, updated_at FROM posts WHERE status = 'published' ORDER BY published_at DESC LIMIT ?",
  ).bind(limit).all();
  return results;
}

async function list(env) {
  let posts = [];
  let failed = false;
  try { posts = await published(env); } catch (e) { failed = true; console.error("blog list failed", e?.message); }
  const cards = posts.length
    ? `<div class="grid g3">${posts.map(postCard).join("")}</div>`
    : `<p class="muted">${failed ? "Articles are temporarily unavailable. Please try again shortly." : "No articles yet. Check back soon."}</p>`;
  const body = `<section class="page-head has-img" style="--img:url(/assets/photos/touch-light.jpg)"><div class="wrap"><span class="eyebrow" style="color:var(--red-hi)">Insights</span><h1>Ideas worth acting on</h1><p>Articles and perspectives on technology, data, AI and digital operations.</p></div></section><section class="section"><div class="wrap">${cards}</div></section>`;
  return serveShell(env, {
    title: "Insights | Zionstand",
    desc: "Articles and perspectives on digital transformation, AI and digital operations from Zionstand.",
    canonical: SITE + "/insights/", path: "/insights/", body,
    headExtra: `<link rel="alternate" type="application/rss+xml" title="Zionstand Insights" href="/insights/rss.xml">`,
  });
}

async function post(env, slug) {
  const p = await env.DB.prepare("SELECT * FROM posts WHERE slug = ? AND status = 'published'").bind(slug).first();
  if (!p) return notFound(env);
  const url = `${SITE}/insights/${p.slug}/`;
  const image = p.cover ? abs(p.cover) : "";
  const tags = p.tags ? p.tags.split(",").map((t) => t.trim()).filter(Boolean) : [];
  const ld = {
    "@context": "https://schema.org", "@type": "BlogPosting", headline: p.title, description: p.excerpt,
    datePublished: p.published_at, dateModified: p.updated_at, author: { "@type": "Organization", name: p.author || "Zionstand" },
    publisher: { "@type": "Organization", name: "Zionstand Digital Technologies" }, mainEntityOfPage: url, ...(image ? { image } : {}),
  };
  const head =
    `<meta property="og:type" content="article">${image ? `<meta property="og:image" content="${esc(image)}"><meta name="twitter:card" content="summary_large_image">` : ""}` +
    `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>`;
  const body = `<section class="page-head"><div class="wrap"><a class="link" href="/insights/" style="color:var(--red-hi)">&larr; All insights</a><h1 style="margin-top:14px;max-width:22ch">${esc(p.title)}</h1><p class="post-meta" style="color:#aab0c2;margin-top:14px">${esc(fmtDate(p.published_at))} &middot; ${readingMinutes(p.body_md)} min read &middot; ${esc(p.author || "ZDT")}</p></div></section>
<article class="section"><div class="wrap">${p.cover ? `<div class="post-hero"><img src="${esc(p.cover)}" alt="" width="1600" height="900"></div>` : ""}<div class="prose post-body">${renderMarkdown(p.body_md)}</div>
${tags.length ? `<p class="post-tags">${tags.map((t) => `<span>${esc(t)}</span>`).join("")}</p>` : ""}
<p style="margin-top:36px"><a class="btn" href="/contact/">Talk to us about this</a></p></div></article>`;
  return serveShell(env, { title: `${p.title} | Zionstand`, desc: p.excerpt || p.title, canonical: url, path: `/insights/${p.slug}/`, body, headExtra: head });
}

async function rss(env) {
  let posts = [];
  try { posts = await published(env, 30); } catch { /* empty feed */ }
  const x = (s) => esc(s);
  const items = posts.map((p) => `<item><title>${x(p.title)}</title><link>${SITE}/insights/${x(p.slug)}/</link><guid isPermaLink="true">${SITE}/insights/${x(p.slug)}/</guid><pubDate>${new Date(p.published_at).toUTCString()}</pubDate><description>${x(p.excerpt)}</description></item>`).join("");
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Zionstand Insights</title><link>${SITE}/insights/</link><description>Articles from Zionstand Digital Technologies</description>${items}</channel></rss>`, {
    headers: { "content-type": "application/rss+xml; charset=utf-8", "cache-control": "public, max-age=600" },
  });
}

export async function sitemap(env) {
  let posts = [];
  try { posts = await published(env, 500); } catch { /* static URLs only */ }
  const urls = [...STATIC_URLS.map((p) => `<url><loc>${SITE}${p}</loc></url>`), `<url><loc>${SITE}/insights/</loc></url>`,
    ...posts.map((p) => `<url><loc>${SITE}/insights/${esc(p.slug)}/</loc><lastmod>${esc((p.updated_at || p.published_at || "").slice(0, 10))}</lastmod></url>`)];
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join("")}</urlset>`, {
    headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=600" },
  });
}

export async function handleBlog(request, env, url) {
  if (!env.DB) return notFound(env);
  const path = url.pathname;
  if (path === "/insights") return new Response(null, { status: 301, headers: { location: "/insights/" } });
  if (path === "/insights/") return list(env);
  if (path === "/insights/rss.xml") return rss(env);
  const m = path.match(/^\/insights\/([a-z0-9-]+)(\/?)$/);
  if (!m) return notFound(env);
  if (!m[2]) return new Response(null, { status: 301, headers: { location: `/insights/${m[1]}/` } });
  try { return await post(env, m[1]); } catch (e) { console.error("blog post failed", e?.message); return notFound(env); }
}
