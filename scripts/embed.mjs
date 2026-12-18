// Preview helper: packs dist/ into a JS module so the site can be deployed as a single Worker
// without the static-assets upload API. Production deploys use wrangler.jsonc (assets binding).
import { readdirSync, readFileSync, writeFileSync, mkdirSync, statSync } from "node:fs";
import { join, extname } from "node:path";
const root = new URL("..", import.meta.url).pathname, dist = join(root, "dist"), out = join(root, "dist-embedded");
const types = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".xml": "application/xml", ".txt": "text/plain", ".woff2": "font/woff2", ".webp": "image/webp", ".ico": "image/x-icon" };
const files = {};
(function walk(d) { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) walk(p); else { const rel = "/" + p.slice(dist.length + 1); if (["/_redirects", "/_headers"].includes(rel)) continue; files[rel] = { t: types[extname(n)] || "application/octet-stream", b: readFileSync(p).toString("base64") }; } } })(dist);
mkdirSync(out, { recursive: true });
writeFileSync(join(out, "data.js"), `export const FILES=${JSON.stringify(files)};`);
console.log("embedded", Object.keys(files).length, "files");
