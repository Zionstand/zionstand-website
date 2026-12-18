// Admin interface: layout, styles and small helpers. Server-rendered, no framework.
import { esc, htmlResponse } from "../../shared/html.js";

export const ADMIN_CSS = `
:root{--ink:#0a0b10;--paper:#f4f2ee;--card:#fff;--line:#e3ded4;--text:#14161d;--muted:#6a6f80;--red:#c0141f;--ok:#16794c;--bad:#b42318}
*{box-sizing:border-box}body{margin:0;font:15px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:var(--paper);color:var(--text)}
a{color:var(--red)}h1{font-size:1.5rem;margin:0 0 4px}h2{font-size:1.1rem;margin:28px 0 10px}p{margin:.4em 0}.muted{color:var(--muted)}.small{font-size:.85rem}
.shell{display:grid;grid-template-columns:230px 1fr;min-height:100vh}
.side{background:var(--ink);color:#fff;padding:22px 16px;display:flex;flex-direction:column;gap:4px;position:sticky;top:0;height:100vh}
.side .brand{font:600 1.15rem Georgia,serif;margin-bottom:18px;color:#fff;text-decoration:none;display:flex;gap:10px;align-items:center}
.side a.nav{color:#c9cdd9;text-decoration:none;padding:9px 12px;border-radius:8px}.side a.nav:hover{background:#1a1d27;color:#fff}.side a.nav.on{background:#1f2330;color:#fff;box-shadow:inset 3px 0 var(--red)}
.side .sp{flex:1}.side form{margin:0}.side button.nav{all:unset;cursor:pointer;color:#c9cdd9;padding:9px 12px;border-radius:8px;display:block;width:100%}.side button.nav:hover{background:#1a1d27;color:#fff}
.main{padding:28px clamp(16px,4vw,48px) 80px;max-width:1100px;width:100%}
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:20px}
.grid{display:grid;gap:14px}.g3{grid-template-columns:repeat(3,1fr)}.g2{grid-template-columns:1fr 1fr}
.stat b{font-size:1.9rem;display:block}
table{width:100%;border-collapse:collapse;background:var(--card);border:1px solid var(--line);border-radius:12px;overflow:hidden}
th,td{text-align:left;padding:11px 14px;border-bottom:1px solid var(--line);vertical-align:top}th{font-size:.78rem;text-transform:uppercase;letter-spacing:.06em;color:var(--muted);background:#faf8f4}tr:last-child td{border:0}
label{display:block;font-weight:600;margin:16px 0 5px;font-size:.9rem}
input[type=text],input[type=email],input[type=password],input[type=date],input[type=number],input[type=url],select,textarea{width:100%;padding:10px 12px;border:1px solid #d5cfc3;border-radius:8px;font:inherit;background:#fff;color:var(--text)}
textarea{min-height:90px;resize:vertical}textarea.md{min-height:420px;font:13.5px/1.6 ui-monospace,Menlo,Consolas,monospace}
input:focus,textarea:focus,select:focus,button:focus-visible,a:focus-visible{outline:2px solid var(--red);outline-offset:2px}
.btn{display:inline-block;background:var(--red);color:#fff;border:0;border-radius:8px;padding:10px 18px;font:600 .92rem system-ui;cursor:pointer;text-decoration:none}.btn:hover{filter:brightness(.92)}
.btn.sec{background:#fff;color:var(--text);border:1px solid #d5cfc3}.btn.bad{background:var(--bad)}.btn.sm{padding:6px 12px;font-size:.82rem}
.row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.row.sb{justify-content:space-between}
.flash{padding:11px 14px;border-radius:8px;margin:0 0 16px;font-weight:500}.flash.ok{background:#e6f4ec;color:var(--ok)}.flash.err{background:#fdecea;color:var(--bad)}
.pill{display:inline-block;padding:2px 10px;border-radius:99px;font-size:.75rem;font-weight:600}.pill.pub{background:#e6f4ec;color:var(--ok)}.pill.draft{background:#f0eadd;color:#7a6a3a}
.split{display:grid;grid-template-columns:1.3fr 1fr;gap:18px;align-items:start}
.preview{background:#fff;border:1px solid var(--line);border-radius:10px;padding:18px;min-height:420px;overflow:auto}.preview img{max-width:100%;border-radius:8px}.preview pre{background:#f4f2ee;padding:10px;overflow:auto}
.fieldgroup{margin-top:26px}.fieldgroup h2{text-transform:capitalize}
.field{background:#fff;border:1px solid var(--line);border-radius:10px;padding:12px 14px;margin:8px 0}.field label{margin:0 0 4px}.field .def{color:var(--muted);font-size:.8rem;margin-top:4px}
.login{max-width:400px;margin:9vh auto;padding:0 16px}.login .card{padding:28px}
.mediagrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:12px}.mediagrid .card{padding:8px;font-size:.8rem}.mediagrid img{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:6px;background:#eee}
code,.mono{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:.85em;word-break:break-all}
@media(max-width:860px){.shell{grid-template-columns:1fr}.side{position:static;height:auto;flex-direction:row;flex-wrap:wrap}.side .sp{display:none}.g3,.g2,.split{grid-template-columns:1fr}}
`;

const MARK = `<svg width="22" height="26" viewBox="0 0 40 48" aria-hidden="true"><path d="M2 2h36l-5 11H7z" fill="#c0141f"/><path d="M8 17h24l-4 10H12z" fill="#8f0f18"/><path d="M13 31h14l-7 15z" fill="#6d0b12"/></svg>`;

export const CONFIRM_JS = "document.addEventListener('submit',function(e){var m=e.target.getAttribute&&e.target.getAttribute('data-confirm');if(m&&!window.confirm(m)){e.preventDefault()}},true);";

export function nonce() {
  return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16)))).replace(/[+/=]/g, "");
}

export function adminResponse(inner, { title = "Admin", nonceVal, status = 200 } = {}) {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${esc(title)} | Zionstand admin</title><link rel="icon" href="/assets/brand/icon.png"><style>${ADMIN_CSS}</style></head><body>${inner}</body></html>`;
  return htmlResponse(html, status, {
    "content-security-policy": `default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:; script-src 'nonce-${nonceVal}'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`,
    "x-robots-tag": "noindex",
  });
}

const NAV = [
  ["/admin/", "Dashboard"],
  ["/admin/posts", "Blog posts"],
  ["/admin/content", "Site content"],
  ["/admin/media", "Media"],
  ["/admin/workshop", "Workshop"],
  ["/admin/team", "Team"],
  ["/admin/account", "My account"],
];

export function shell({ session, path, body, flash, title, nonceVal, script = "" }) {
  const nav = NAV.map(([href, label]) => {
    const on = href === "/admin/" ? path === "/admin" || path === "/admin/" : path.startsWith(href);
    return `<a class="nav${on ? " on" : ""}" href="${href}">${label}</a>`;
  }).join("");
  const f = flash ? `<div class="flash ${flash.type}" role="status">${esc(flash.text)}</div>` : "";
  const inner = `<div class="shell"><aside class="side"><a class="brand" href="/admin/">${MARK}Zionstand</a>${nav}<a class="nav" href="/" target="_blank" rel="noopener">View site</a><div class="sp"></div><div class="small muted" style="padding:6px 12px">${esc(session.user.email)}</div><form method="post" action="/admin/logout"><input type="hidden" name="_csrf" value="${esc(session.csrf)}"><button class="nav" type="submit">Log out</button></form></aside><main class="main">${f}${body}</main></div><script nonce="${nonceVal}">${CONFIRM_JS}${script}</script>`;
  return adminResponse(inner, { title, nonceVal });
}

export const csrfField = (session) => `<input type="hidden" name="_csrf" value="${esc(session.csrf)}">`;
