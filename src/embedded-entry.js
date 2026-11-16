// Live entry: serves the bundled static assets through the same ASSETS interface the main Worker expects.
// Pages, redirects, blog and admin are all handled by worker.js.
import worker from "./worker.js";
import { FILES } from "../dist-embedded/data.js";

const bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
const SEC = { "x-content-type-options": "nosniff", "referrer-policy": "strict-origin-when-cross-origin" };

async function serve(request) {
  const f = FILES[new URL(request.url).pathname];
  if (!f) return new Response("Not found", { status: 404 });
  return new Response(bytes(f.b), { headers: { "content-type": f.t, "cache-control": "public, max-age=3600", ...SEC } });
}

export default { fetch: (req, env, ctx) => worker.fetch(req, { ...env, ASSETS: { fetch: serve } }, ctx) };
