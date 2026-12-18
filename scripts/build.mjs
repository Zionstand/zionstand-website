// Build: site/pages/*.html + site/layout.html
//   -> dist/                    static assets only (css, js, images)
//   -> src/generated/site.js    rendered pages, layout shell, redirects and the editable-content schema
// The Worker serves HTML itself so it can apply admin edits on the server.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, cpSync, rmSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { build as esbuild } from "esbuild";
import { PRODUCTS } from "../src/products.js";

const root = new URL("..", import.meta.url).pathname;
const out = join(root, "dist");
const gen = join(root, "src/generated");
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
mkdirSync(gen, { recursive: true });
cpSync(join(root, "site/static"), out, { recursive: true });
mkdirSync(join(out, "assets/vendor"), { recursive: true });
for (const f of ["gsap.min.js", "ScrollTrigger.min.js"]) cpSync(join(root, "node_modules/gsap/dist", f), join(out, "assets/vendor", f));

// Hero art: the shared generative core plus the small glue that runs it on the homepage.
writeFileSync(join(out, "assets/hero-art.js"), readFileSync(join(root, "tools/hero-art/zdt-flow.js"), "utf8") + readFileSync(join(root, "site/hero-art-glue.js"), "utf8"));

// Orb: Three.js bundled into one lazy-loaded file, only fetched when the section nears the viewport.
await esbuild({ entryPoints: [join(root, "site/orb-three.src.js")], bundle: true, minify: true, format: "iife", globalName: "ZdtOrb", target: "es2019", legalComments: "none", outfile: join(out, "assets/orb-three.js") });

const hash = (f) => createHash("md5").update(readFileSync(join(out, f))).digest("hex").slice(0, 8);
const V = { css: hash("assets/site.css"), js: hash("assets/site.js"), gsap: hash("assets/vendor/gsap.min.js"), art: hash("assets/hero-art.js"), orb: hash("assets/orb-three.js"), orbjs: hash("assets/orb-story.js") };
const SITE = "https://zionstand.com";
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

let layout = readFileSync(join(root, "site/layout.html"), "utf8")
  .replaceAll("{{v_css}}", V.css).replaceAll("{{v_js}}", V.js).replaceAll("{{v_gsap}}", V.gsap);

const productCards = PRODUCTS.map((p) => {
  const soon = p.state === "soon";
  const chip = soon
    ? `<span class="chip soon"><i></i><b>Coming soon</b></span>`
    : `<span class="chip live" data-status-chip="${p.id}"><i></i><b>Checking</b></span>`;
  const href = p.ctaHref || p.url;
  const ext = p.ctaHref ? "" : ` target="_blank" rel="noopener"`;
  return `
<article class="product${soon ? " soon" : ""}" data-product="${p.id}">
  <div><h3>${esc(p.name)}</h3><span class="domain">${esc(p.url.replace("https://", ""))}</span></div>
  <p data-cms="product.${p.id}.text" data-cms-label="${esc(p.name)}: description">${esc(p.tagline)}</p>
  <div class="product-side">${chip}<a class="link" href="${esc(href)}"${ext}><span data-cms="product.${p.id}.cta" data-cms-label="${esc(p.name)}: link text">${esc(p.cta || "Open " + p.name)}</span></a></div>
</article>`;
}).join("\n");

const render = (tpl, v) =>
  tpl.replaceAll("{{title}}", v.title).replaceAll("{{desc}}", v.desc).replaceAll("{{canonical}}", v.canonical)
    .replaceAll("{{path}}", v.path).replaceAll("{{head_extra}}", v.head_extra || "").replace("{{body}}", () => v.body);

const pages = {};
const urls = [];
for (const f of readdirSync(join(root, "site/pages")).filter((f) => f.endsWith(".html"))) {
  const raw = readFileSync(join(root, "site/pages", f), "utf8");
  const m = raw.match(/^<!--title:\s*(.*?)\|desc:\s*(.*?)\|-->\n?/);
  const slug = f.replace(".html", "");
  const path = slug === "index" ? "/" : slug === "404" ? "/404" : `/${slug}/`;
  const title = m ? m[1] : "Zionstand Digital Technologies";
  const body = raw.replace(/^<!--title:.*?-->\n?/, "").replaceAll("{{PRODUCT_CARDS}}", productCards).replaceAll("{{v_art}}", V.art).replaceAll("{{v_orb}}", V.orb).replaceAll("{{v_orbjs}}", V.orbjs);
  pages[path] = render(layout, {
    title: slug === "index" ? title : `${title} | Zionstand`,
    desc: m ? m[2] : "", canonical: SITE + (path === "/404" ? "/" : path), path, body,
  });
  if (path !== "/404") urls.push(path);
}

// Editable-content schema: every [data-cms], [data-cms-href], [data-cms-count] in the rendered pages.
const decode = (s) => s.replace(/&rarr;/g, "→").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&").trim();
const attrsOf = (s) => Object.fromEntries([...s.matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
const schema = new Map();
for (const [path, html] of Object.entries(pages)) {
  for (const m of html.matchAll(/<([a-z0-9]+)\b([^>]*\bdata-cms(?:-href|-count)?="[^"]+"[^>]*)>([^<]*)/g)) {
    const a = attrsOf(m[2]);
    const group = (a["data-cms"] || a["data-cms-href"] || a["data-cms-count"]).split(".")[0];
    const add = (key, type, def) => {
      if (schema.has(key)) return;
      schema.set(key, { key, type, group, page: path, label: a["data-cms-label"] || key.split(".").slice(1).join(" ").replace(/[_-]/g, " "), def });
    };
    if (a["data-cms"]) add(a["data-cms"], "text", decode(m[3]));
    if (a["data-cms-href"]) add(a["data-cms-href"], "href", decode(a.href || ""));
    if (a["data-cms-count"]) add(a["data-cms-count"], "number", a["data-count"] || "0");
  }
}

const redirects = {
  "/our-services/": "/services/", "/our-services/partners-clients/": "/clients/", "/they-trust-us/": "/clients/",
  "/our-services/devops-transformation-2/": "/services/#devops", "/architecture-advisory-services/": "/services/#advisory",
  "/solution-architecture-services-244/": "/services/#solution", "/data-architecture-services/": "/services/#data",
  "/about-us/": "/about/", "/news/": "/insights/", "/location/": "/contact/",
  "/articles/": "/insights/how-platform-business-models-are-revolutionizing-healthcare/",
  "/articles-2/": "/insights/ai-game-changing-role-in-customer-experience/",
  "/privacy-policy/": "/privacy/", "/terms-and-conditions/": "/terms/",
};

const shell = layout; // tokens {{title}} {{desc}} {{canonical}} {{path}} {{head_extra}} {{body}} remain for dynamic pages
writeFileSync(
  join(gen, "site.js"),
  `// GENERATED by scripts/build.mjs. Do not edit.\n` +
    `export const PAGES = ${JSON.stringify(pages)};\n` +
    `export const SHELL = ${JSON.stringify(shell)};\n` +
    `export const REDIRECTS = ${JSON.stringify(redirects)};\n` +
    `export const SCHEMA = ${JSON.stringify([...schema.values()])};\n` +
    `export const STATIC_URLS = ${JSON.stringify(urls)};\n`,
);
console.log(`built ${Object.keys(pages).length} pages, ${schema.size} editable fields -> dist/ + src/generated/site.js`);
