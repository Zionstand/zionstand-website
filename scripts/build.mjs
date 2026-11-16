// Tiny static site generator: site/pages/*.html + site/layout.html -> dist/
import { readFileSync, writeFileSync, mkdirSync, readdirSync, cpSync, rmSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { PRODUCTS } from "../src/products.js";

const root = new URL("..", import.meta.url).pathname;
const out = join(root, "dist");
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync(join(root, "site/static"), out, { recursive: true });

mkdirSync(join(out, "assets/vendor"), { recursive: true });
for (const f of ["gsap.min.js", "ScrollTrigger.min.js"]) cpSync(join(root, "node_modules/gsap/dist", f), join(out, "assets/vendor", f));
const hash = (f) => createHash("md5").update(readFileSync(join(out, f))).digest("hex").slice(0, 8);
const V = { css: hash("assets/site.css"), js: hash("assets/site.js"), gsap: hash("assets/vendor/gsap.min.js") };
const layout = readFileSync(join(root, "site/layout.html"), "utf8");
const SITE = "https://zionstand.com";
const pages = readdirSync(join(root, "site/pages")).filter((f) => f.endsWith(".html"));
const urls = [];

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const productCards = PRODUCTS.map((p) => {
  const soon = p.state === "soon";
  const chip = soon
    ? `<span class="chip soon"><i></i><b>Coming soon</b></span>`
    : `<span class="chip live" data-status-chip="${p.id}"><i></i><b>Checking</b></span>`;
  const href = p.ctaHref || p.url;
  const ext = p.ctaHref ? "" : ` target="_blank" rel="noopener"`;
  return `
<article class="product${soon ? " soon" : ""}" data-product="${p.id}">
  <div class="product-top">${chip}<span class="muted mono">${esc(p.url.replace("https://", ""))}</span></div>
  <h3>${esc(p.name)}</h3><p>${esc(p.tagline)}</p>
  <a class="link" href="${esc(href)}"${ext}>${esc(p.cta || "Open " + p.name)} <span aria-hidden="true">&rarr;</span></a>
</article>`;
}).join("\n");

for (const f of pages) {
  const raw = readFileSync(join(root, "site/pages", f), "utf8");
  const m = raw.match(/^<!--title:\s*(.*?)\|desc:\s*(.*?)\|-->\n?/);
  const title = m ? m[1] : "Zionstand Digital Technologies";
  const desc = m ? m[2] : "";
  const body = raw.replace(/^<!--title:.*?-->\n?/, "").replaceAll("{{PRODUCT_CARDS}}", productCards);
  const slug = f.replace(".html", "");
  const path = slug === "index" ? "/" : `/${slug}/`;
  const html = layout
    .replaceAll("{{title}}", slug === "index" ? title : `${title} | Zionstand`)
    .replaceAll("{{desc}}", desc)
    .replaceAll("{{canonical}}", SITE + path)
    .replaceAll("{{path}}", path)
    .replaceAll("{{v_css}}", V.css).replaceAll("{{v_js}}", V.js).replaceAll("{{v_gsap}}", V.gsap)
    .replace("{{body}}", body);
  const dest = slug === "index" ? join(out, "index.html") : slug === "404" ? join(out, "404.html") : join(out, slug, "index.html");
  mkdirSync(join(dest, ".."), { recursive: true });
  writeFileSync(dest, html);
  if (slug !== "404") urls.push(SITE + path);
}
writeFileSync(join(out, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `<url><loc>${u}</loc></url>`).join("\n")}\n</urlset>\n`);
writeFileSync(join(out, "robots.txt"), `User-agent: *\nAllow: /\nSitemap: ${SITE}/sitemap.xml\n`);
writeFileSync(join(out, "_headers"), `/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  X-Frame-Options: DENY\n/assets/*\n  Cache-Control: public, max-age=86400\n/assets/photos/*\n  Cache-Control: public, max-age=2592000\n`);
console.log(`built ${pages.length} pages ->`, existsSync(out) ? "dist/" : "?");
writeFileSync(join(out, "_redirects"), [
  "/our-services/ /services/ 301","/our-services/partners-clients/ /clients/ 301","/they-trust-us/ /clients/ 301",
  "/our-services/devops-transformation-2/ /services/#devops 301","/architecture-advisory-services/ /services/#advisory 301",
  "/solution-architecture-services-244/ /services/#solution 301","/data-architecture-services/ /services/#data 301",
  "/about-us/ /about/ 301","/news/ /insights/ 301","/articles/ /insights/ 301","/articles-2/ /insights/ 301","/location/ /contact/ 301",
  "/privacy-policy/ /privacy/ 301","/terms-and-conditions/ /terms/ 301",
].join("\n") + "\n");
