// Preview entry: serves embedded files through the same ASSETS interface the main Worker expects.
import worker from "./worker.js";
import { FILES, REDIRECTS } from "../dist-embedded/data.js";
const bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
const SEC = { "x-content-type-options": "nosniff", "referrer-policy": "strict-origin-when-cross-origin", "x-frame-options": "DENY" };
async function serve(request) {
  const url = new URL(request.url);
  let p = url.pathname;
  if (REDIRECTS[p]) return new Response(null, { status: 301, headers: { location: REDIRECTS[p] } });
  if (!FILES[p] && !FILES[p + "/index.html"] && !FILES[p + "index.html"]) {
    const nf = FILES["/404.html"];
    return new Response(nf ? bytes(nf.b) : "Not found", { status: 404, headers: { "content-type": "text/html; charset=utf-8", ...SEC } });
  }
  if (!FILES[p] && FILES[p + "/index.html"]) return new Response(null, { status: 301, headers: { location: p + "/" } });
  const f = FILES[p] || FILES[p + "index.html"];
  const cache = p.startsWith("/assets/") ? "public, max-age=3600" : "public, max-age=300";
  return new Response(bytes(f.b), { headers: { "content-type": f.t, "cache-control": cache, ...SEC } });
}
export default { fetch: (req, env, ctx) => worker.fetch(req, { ...env, ASSETS: { fetch: serve } }, ctx) };
