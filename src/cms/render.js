// Public page rendering: static pages plus admin-edited text, applied on the server (no flash, no layout shift).
import { PAGES, SHELL, SCHEMA } from "../generated/site.js";
import { esc, fmtDate } from "../../shared/html.js";
import { readingMinutes } from "../../shared/markdown.js";

const KEYS = new Set(SCHEMA.map((f) => f.key));
const SAFE_HREF = /^(\/|#|https:\/\/|http:\/\/|mailto:|tel:)/i;

// Fail open: if the database is unavailable the page renders with its built-in text.
export async function loadOverrides(env) {
  if (!env.DB) return {};
  try {
    const { results } = await env.DB.prepare("SELECT key, value FROM site_content").all();
    const m = {};
    for (const r of results) if (KEYS.has(r.key)) m[r.key] = r.value;
    return m;
  } catch (e) {
    console.error("loadOverrides failed", e?.message);
    return {};
  }
}

export async function latestPostsHtml(env, limit = 3) {
  if (!env.DB) return "";
  try {
    const { results } = await env.DB.prepare(
      "SELECT slug, title, excerpt, cover, body_md, published_at FROM posts WHERE status = 'published' ORDER BY published_at DESC LIMIT ?",
    ).bind(limit).all();
    return dispatchHtml(results);
  } catch (e) {
    console.error("latestPostsHtml failed", e?.message);
    return "";
  }
}

export function postCard(p) {
  const cover = p.cover
    ? `<div class="post-cover"><img src="${esc(p.cover)}" alt="" width="1200" height="675" loading="lazy"></div>`
    : "";
  return `<a class="card post-card rv" href="/insights/${esc(p.slug)}/">${cover}<span class="post-meta">${esc(fmtDate(p.published_at))} &middot; ${readingMinutes(p.body_md)} min read</span><h3>${esc(p.title)}</h3><p>${esc(p.excerpt)}</p><span class="link">Read article</span></a>`;
}

// Home page: the newest article leads, the others follow as a short list (news of unequal weight).
function dispatchHtml(posts) {
  if (!posts.length) return "";
  const meta = (p) => `<span class="post-meta">${esc(fmtDate(p.published_at))} &middot; ${readingMinutes(p.body_md)} min read</span>`;
  const [first, ...rest] = posts;
  const cover = first.cover ? `<div class="post-cover"><img src="${esc(first.cover)}" alt="" width="1200" height="675" loading="lazy"></div>` : "";
  const lead = `<a class="lead-post" href="/insights/${esc(first.slug)}/">${cover}<div>${meta(first)}<h3>${esc(first.title)}</h3><p>${esc(first.excerpt)}</p></div></a>`;
  const list = rest.length ? `<div class="rest">${rest.map((p) => `<a class="item" href="/insights/${esc(p.slug)}/">${meta(p)}<h3>${esc(p.title)}</h3></a>`).join("")}</div>` : "";
  return lead + list;
}

function rewriter(ov, latest) {
  return new HTMLRewriter()
    .on("[data-cms]", {
      element(el) {
        const k = el.getAttribute("data-cms");
        if (k in ov) el.setInnerContent(ov[k], { html: false });
      },
    })
    .on("[data-cms-href]", {
      element(el) {
        const k = el.getAttribute("data-cms-href");
        const v = (ov[k] || "").trim();
        if (v && SAFE_HREF.test(v)) el.setAttribute("href", v);
      },
    })
    .on("[data-cms-count]", {
      element(el) {
        const k = el.getAttribute("data-cms-count");
        const m = String(ov[k] ?? "").match(/^\d{1,9}/);
        if (!m) return;
        el.setAttribute("data-count", m[0]);
        el.setInnerContent(m[0] + (el.getAttribute("data-suffix") || ""));
      },
    })
    .on("[data-latest-posts]", {
      element(el) {
        if (latest) el.setInnerContent(latest, { html: true });
      },
    });
}

const htmlHeaders = (extra = {}) => ({
  "content-type": "text/html; charset=utf-8",
  "cache-control": "no-cache",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "strict-origin-when-cross-origin",
  ...extra,
});

export async function servePage(env, path, status = 200) {
  const html = PAGES[path];
  if (!html) return null;
  const [ov, latest] = await Promise.all([loadOverrides(env), path === "/" ? latestPostsHtml(env) : ""]);
  const res = new Response(html, { status, headers: htmlHeaders() });
  return Object.keys(ov).length || latest ? rewriter(ov, latest).transform(res) : res;
}

// Dynamic pages (blog etc.) share the same shell, so header, footer and editable footer text match.
export async function serveShell(env, { title, desc, canonical, path, body, headExtra = "", status = 200 }) {
  const html = SHELL.replaceAll("{{title}}", esc(title)).replaceAll("{{desc}}", esc(desc)).replaceAll("{{canonical}}", esc(canonical))
    .replaceAll("{{path}}", esc(path)).replaceAll("{{head_extra}}", headExtra).replace("{{body}}", () => body);
  const ov = await loadOverrides(env);
  const res = new Response(html, { status, headers: htmlHeaders() });
  return Object.keys(ov).length ? rewriter(ov, "").transform(res) : res;
}

export const notFound = async (env) => (await servePage(env, "/404", 404)) || new Response("Not found", { status: 404 });
