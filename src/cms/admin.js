// Admin backend for zionstand.com: posts, editable site text, media, team. Server-rendered.
import { esc, redirect, jsonResponse, slugify, fmtDate } from "../../shared/html.js";
import * as A from "../../shared/auth.js";
import { renderMarkdown } from "../../shared/markdown.js";
import { SCHEMA } from "../generated/site.js";
import { adminResponse, shell, nonce, csrfField } from "./adminui.js";
import { workshopAdminBody, workshopCsv } from "../workshop.js";

const SAFE_HREF = /^(\/|#|https:\/\/|http:\/\/|mailto:|tel:)/i;
const MAX_IMG = 5 * 1024 * 1024;
const SCHEMA_MAP = new Map(SCHEMA.map((f) => [f.key, f]));

const forbidden = () => new Response("Forbidden", { status: 403, headers: { "content-type": "text/plain" } });
const audit = (env, uid, action, detail = "") =>
  env.DB.prepare("INSERT INTO audit (user_id, action, detail) VALUES (?, ?, ?)").bind(uid, action, String(detail).slice(0, 300)).run().catch(() => {});
const flashOf = (url) => (url.searchParams.get("ok") ? { type: "ok", text: url.searchParams.get("ok") } : url.searchParams.get("err") ? { type: "err", text: url.searchParams.get("err") } : null);
const back = (path, ok, err) => redirect(`${path}?${ok ? "ok=" + encodeURIComponent(ok) : "err=" + encodeURIComponent(err)}`);

// ---------- auth pages ----------
function authPage(title, inner, status = 200, nonceVal = nonce()) {
  return adminResponse(`<div class="login"><div style="text-align:center;margin-bottom:18px"><b style="font:600 1.3rem Georgia,serif">Zionstand</b><div class="muted small">Site admin</div></div><div class="card">${inner}</div></div>`, { title, nonceVal, status });
}

function loginPage(msg = "", email = "", status = 200) {
  return authPage("Log in", `<h1>Log in</h1>${msg ? `<div class="flash err" role="alert">${esc(msg)}</div>` : ""}<form method="post" action="/admin/login"><label for="e">Email</label><input id="e" type="email" name="email" value="${esc(email)}" autocomplete="username" required autofocus><label for="p">Password</label><input id="p" type="password" name="password" autocomplete="current-password" required><p style="margin-top:20px"><button class="btn" type="submit">Log in</button></p></form>`, status);
}

async function loginPost(request, env) {
  if (!A.originOk(request)) return forbidden();
  const form = await request.formData();
  const email = String(form.get("email") || "").trim().toLowerCase().slice(0, 200);
  const pw = String(form.get("password") || "").slice(0, 300);
  const kIp = "ip:" + A.clientIp(request), kEm = "em:" + email;
  if ((await A.rateLimited(env.DB, kIp, 12)) || (await A.rateLimited(env.DB, kEm, 6))) return loginPage("Too many attempts. Wait 15 minutes and try again.", email, 429);
  const user = A.emailOk(email) ? await env.DB.prepare("SELECT * FROM users WHERE email = ?").bind(email).first() : null;
  const ok = user ? await A.verifyPassword(pw, user) : (await A.dummyVerify(pw), false);
  if (!ok) {
    await A.recordFailure(env.DB, kIp); await A.recordFailure(env.DB, kEm);
    return loginPage("Email or password is not right. Check both and try again.", email, 401);
  }
  await A.clearFailures(env.DB, kEm);
  const token = await A.createSession(env.DB, user.id);
  await audit(env, user.id, "login");
  return redirect("/admin/", 303, { "set-cookie": A.sessionCookie(token) });
}

async function setupGet(env, url) {
  const t = url.searchParams.get("token") || "";
  if (!(await A.findSetupToken(env.DB, t))) return authPage("Link expired", `<h1>This link has expired</h1><p class="muted">Setup links work once and last 24 hours. Ask an admin for a new one.</p>`, 410);
  return setupForm(t);
}
function setupForm(token, msg = "", v = {}) {
  return authPage("Create your account", `<h1>Create your account</h1><p class="muted small">Choose the email and password you will use to log in.</p>${msg ? `<div class="flash err" role="alert">${esc(msg)}</div>` : ""}<form method="post" action="/admin/setup"><input type="hidden" name="token" value="${esc(token)}"><label for="n">Your name</label><input id="n" type="text" name="name" value="${esc(v.name || "")}" autocomplete="name" required><label for="e">Email</label><input id="e" type="email" name="email" value="${esc(v.email || "")}" autocomplete="username" required><label for="p">Password (10 characters or more)</label><input id="p" type="password" name="password" autocomplete="new-password" minlength="10" required><label for="p2">Repeat password</label><input id="p2" type="password" name="password2" autocomplete="new-password" required><p style="margin-top:20px"><button class="btn" type="submit">Create account</button></p></form>`, msg ? 400 : 200);
}
async function setupPost(request, env) {
  if (!A.originOk(request)) return forbidden();
  const f = await request.formData();
  const token = String(f.get("token") || ""), name = String(f.get("name") || "").trim().slice(0, 100);
  const email = String(f.get("email") || "").trim().toLowerCase(), pw = String(f.get("password") || ""), pw2 = String(f.get("password2") || "");
  const row = await A.findSetupToken(env.DB, token);
  if (!row) return authPage("Link expired", `<h1>This link has expired</h1><p class="muted">Ask an admin for a new one.</p>`, 410);
  const v = { name, email };
  if (!name) return setupForm(token, "Enter your name.", v);
  if (!A.emailOk(email)) return setupForm(token, "Enter a valid email address.", v);
  const prob = A.passwordProblem(pw);
  if (prob) return setupForm(token, prob, v);
  if (pw !== pw2) return setupForm(token, "The two passwords do not match.", v);
  if (await env.DB.prepare("SELECT 1 FROM users WHERE email = ?").bind(email).first()) return setupForm(token, "An account with that email already exists.", v);
  if (!(await A.consumeSetupToken(env.DB, token))) return authPage("Link used", `<h1>This link was already used</h1>`, 410);
  const h = await A.hashPassword(pw, Number(env.AUTH_ITERATIONS) || A.DEFAULT_ITERATIONS);
  const r = await env.DB.prepare("INSERT INTO users (email, name, pw_hash, pw_salt, iterations, role) VALUES (?, ?, ?, ?, ?, ?)").bind(email, name, h.hash, h.salt, h.iterations, row.role).run();
  const uid = r.meta.last_row_id;
  await audit(env, uid, "account_created", email);
  return redirect("/admin/", 303, { "set-cookie": A.sessionCookie(await A.createSession(env.DB, uid)) });
}

// ---------- dashboard ----------
async function dashboard(env, ctx) {
  const c = await env.DB.prepare("SELECT (SELECT COUNT(*) FROM posts WHERE status='published') AS pub, (SELECT COUNT(*) FROM posts WHERE status='draft') AS dr, (SELECT COUNT(*) FROM site_content) AS ed, (SELECT COUNT(*) FROM media) AS md").first();
  const { results: recent } = await env.DB.prepare("SELECT id, title, status, updated_at FROM posts ORDER BY updated_at DESC LIMIT 5").all();
  const { results: log } = await env.DB.prepare("SELECT a.action, a.detail, a.at, u.email FROM audit a LEFT JOIN users u ON u.id = a.user_id ORDER BY a.id DESC LIMIT 8").all();
  const body = `<h1>Dashboard</h1><p class="muted">Welcome back${ctx.session.user.name ? ", " + esc(ctx.session.user.name) : ""}.</p>
<div class="grid g3" style="margin:18px 0"><div class="card stat"><b>${c.pub}</b>Published posts</div><div class="card stat"><b>${c.dr}</b>Drafts</div><div class="card stat"><b>${c.ed}</b>Customised text fields</div></div>
<div class="row" style="margin-bottom:8px"><a class="btn" href="/admin/posts/new">Write a post</a><a class="btn sec" href="/admin/content">Edit site text</a><a class="btn sec" href="/admin/media">Media</a></div>
<h2>Recent posts</h2><table><tr><th>Title</th><th>Status</th><th>Updated</th></tr>${recent.map((p) => `<tr><td><a href="/admin/posts/${p.id}">${esc(p.title)}</a></td><td><span class="pill ${p.status === "published" ? "pub" : "draft"}">${p.status}</span></td><td>${esc(p.updated_at)}</td></tr>`).join("") || `<tr><td colspan="3" class="muted">No posts yet.</td></tr>`}</table>
<h2>Recent activity</h2><table><tr><th>When (UTC)</th><th>Who</th><th>What</th></tr>${log.map((l) => `<tr><td>${esc(l.at)}</td><td>${esc(l.email || "")}</td><td>${esc(l.action)} ${esc(l.detail)}</td></tr>`).join("") || `<tr><td colspan="3" class="muted">Nothing yet.</td></tr>`}</table>`;
  return shell({ ...ctx, body, title: "Dashboard" });
}

// ---------- posts ----------
async function postsList(env, ctx) {
  const { results } = await env.DB.prepare("SELECT id, slug, title, status, published_at, updated_at FROM posts ORDER BY COALESCE(published_at, updated_at) DESC").all();
  const body = `<div class="row sb"><h1>Blog posts</h1><a class="btn" href="/admin/posts/new">New post</a></div><p class="muted">Posts appear on /insights/ and the latest three on the home page.</p><table style="margin-top:14px"><tr><th>Title</th><th>Status</th><th>Date</th><th></th></tr>${results.map((p) => `<tr><td><a href="/admin/posts/${p.id}"><b>${esc(p.title)}</b></a><div class="small muted mono">/insights/${esc(p.slug)}/</div></td><td><span class="pill ${p.status === "published" ? "pub" : "draft"}">${p.status}</span></td><td>${esc(fmtDate(p.published_at) || "-")}</td><td>${p.status === "published" ? `<a class="small" href="/insights/${esc(p.slug)}/" target="_blank" rel="noopener">View</a>` : ""}</td></tr>`).join("") || `<tr><td colspan="4" class="muted">No posts yet.</td></tr>`}</table>`;
  return shell({ ...ctx, body, title: "Blog posts" });
}

const EDITOR_JS = `
(function(){
var csrf=document.getElementById('pf').dataset.csrf, md=document.getElementById('md'), pv=document.getElementById('pv'), t;
function prev(){clearTimeout(t);t=setTimeout(function(){fetch('/admin/preview',{method:'POST',headers:{'content-type':'application/json','x-csrf':csrf},body:JSON.stringify({md:md.value})}).then(function(r){return r.json()}).then(function(d){pv.innerHTML=d.html}).catch(function(){})},300)}
md.addEventListener('input',prev);prev();
var title=document.getElementById('title'),slug=document.getElementById('slug'),touched=slug.value!=='';
slug.addEventListener('input',function(){touched=true});
title.addEventListener('input',function(){if(!touched){slug.value=title.value.toLowerCase().normalize('NFKD').replace(/[\\u0300-\\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,80)}});
var file=document.getElementById('file'),mode=null;
function up(f,cb){var fd=new FormData();fd.append('_csrf',csrf);fd.append('file',f);var s=document.getElementById('upstatus');s.textContent='Uploading...';fetch('/admin/media/upload',{method:'POST',headers:{'x-requested-with':'fetch'},body:fd}).then(function(r){return r.json()}).then(function(d){if(d.url){s.textContent='Uploaded.';cb(d.url)}else{s.textContent=d.error||'Upload failed.'}}).catch(function(){s.textContent='Upload failed.'})}
document.getElementById('imgUp').addEventListener('click',function(){mode='body';file.click()});
document.getElementById('coverUp').addEventListener('click',function(){mode='cover';file.click()});
file.addEventListener('change',function(){var f=file.files[0];if(!f)return;up(f,function(url){if(mode==='cover'){document.getElementById('cover').value=url}else{var a=md.selectionStart,b=md.selectionEnd,ins='![describe the image]('+url+')';md.value=md.value.slice(0,a)+ins+md.value.slice(b);prev()}file.value=''})});
})();`;

async function postEditor(env, ctx, id) {
  const p = id
    ? await env.DB.prepare("SELECT * FROM posts WHERE id = ?").bind(id).first()
    : { id: "", title: "", slug: "", excerpt: "", cover: "", tags: "", author: ctx.session.user.name || "ZDT", status: "draft", published_at: "", body_md: "" };
  if (!p) return null;
  const nonceVal = ctx.nonceVal;
  const body = `<form method="post" action="/admin/posts/save" id="pf" data-csrf="${esc(ctx.session.csrf)}">${csrfField(ctx.session)}<input type="hidden" name="id" value="${esc(p.id)}">
<div class="row sb"><h1>${id ? "Edit post" : "New post"}</h1><div class="row"><select name="status" aria-label="Status"><option value="draft"${p.status === "draft" ? " selected" : ""}>Draft</option><option value="published"${p.status === "published" ? " selected" : ""}>Published</option></select><button class="btn" type="submit">Save</button></div></div>
<label for="title">Title</label><input id="title" type="text" name="title" value="${esc(p.title)}" maxlength="200" required>
<div class="grid g2"><div><label for="slug">URL ending</label><input id="slug" type="text" name="slug" value="${esc(p.slug)}" maxlength="80" pattern="[a-z0-9\\-]*"><div class="small muted">zionstand.com/insights/<b>this-part</b>/. Leave blank to build it from the title.</div></div><div><label for="pub_date">Publish date</label><input id="pub_date" type="date" name="pub_date" value="${esc((p.published_at || "").slice(0, 10))}"><div class="small muted">Blank means today, at the moment you publish.</div></div></div>
<label for="excerpt">Summary (used in lists and search results)</label><textarea id="excerpt" name="excerpt" rows="2" maxlength="400">${esc(p.excerpt)}</textarea>
<div class="grid g2"><div><label for="cover">Cover image</label><input id="cover" type="text" name="cover" value="${esc(p.cover)}" placeholder="/media/... or https://..."><p><button type="button" class="btn sec sm" id="coverUp">Upload image</button></p></div><div><label for="tags">Tags (comma separated)</label><input id="tags" type="text" name="tags" value="${esc(p.tags)}"><label for="author">Author</label><input id="author" type="text" name="author" value="${esc(p.author)}" maxlength="80"></div></div>
<div class="split"><div><label for="md">Article (Markdown)</label><p class="small muted">Use # for headings, **bold**, *italic*, - for lists, [text](url) for links. <button type="button" class="btn sec sm" id="imgUp">Insert image</button> <span id="upstatus" class="small"></span></p><textarea id="md" class="md" name="body_md">${esc(p.body_md)}</textarea></div><div><label>Preview</label><div class="preview prose" id="pv"></div></div></div>
<input type="file" id="file" hidden accept="image/png,image/jpeg,image/gif,image/webp">
<p style="margin-top:18px"><button class="btn" type="submit">Save</button></p></form>
${id ? `<form method="post" action="/admin/posts/delete" data-confirm="Delete this post permanently?" style="margin-top:28px">${csrfField(ctx.session)}<input type="hidden" name="id" value="${esc(id)}"><button class="btn bad sm" type="submit">Delete post</button></form>` : ""}`;
  return shell({ ...ctx, body, title: id ? "Edit post" : "New post", script: EDITOR_JS, nonceVal });
}

async function postSave(env, ctx, f) {
  const id = Number(f.get("id")) || 0;
  const title = String(f.get("title") || "").trim().slice(0, 200);
  const excerpt = String(f.get("excerpt") || "").trim().slice(0, 400);
  const cover = String(f.get("cover") || "").trim().slice(0, 500);
  const tags = String(f.get("tags") || "").split(",").map((t) => t.trim()).filter(Boolean).slice(0, 8).join(", ").slice(0, 200);
  const author = String(f.get("author") || "").trim().slice(0, 80) || "ZDT";
  const status = f.get("status") === "published" ? "published" : "draft";
  const bodyMd = String(f.get("body_md") || "").slice(0, 200000);
  const pubDate = String(f.get("pub_date") || "");
  const here = id ? `/admin/posts/${id}` : "/admin/posts/new";
  if (!title) return back(here, "", "Add a title first.");
  if (cover && !/^(\/media\/|\/assets\/|https:\/\/)/.test(cover)) return back(here, "", "Cover image must start with /media/, /assets/ or https://.");
  let slug = slugify(String(f.get("slug") || "") || title);
  if (!slug) slug = "post";
  for (let i = 2; await env.DB.prepare("SELECT 1 FROM posts WHERE slug = ? AND id != ?").bind(slug, id).first(); i++) slug = slugify(`${slug.replace(/-\d+$/, "")}-${i}`);
  const existing = id ? await env.DB.prepare("SELECT published_at FROM posts WHERE id = ?").bind(id).first() : null;
  let publishedAt = existing?.published_at || null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(pubDate)) publishedAt = `${pubDate}T09:00:00Z`;
  if (status === "published" && !publishedAt) publishedAt = new Date().toISOString().replace(/\.\d+Z$/, "Z");
  if (id) {
    await env.DB.prepare("UPDATE posts SET slug=?, title=?, excerpt=?, body_md=?, cover=?, tags=?, author=?, status=?, published_at=?, updated_at=datetime('now') WHERE id=?").bind(slug, title, excerpt, bodyMd, cover, tags, author, status, publishedAt, id).run();
    await audit(env, ctx.session.user.id, "post_updated", `${title} (${status})`);
    return back(`/admin/posts/${id}`, status === "published" ? "Saved and published." : "Saved as draft.");
  }
  const r = await env.DB.prepare("INSERT INTO posts (slug, title, excerpt, body_md, cover, tags, author, status, published_at) VALUES (?,?,?,?,?,?,?,?,?)").bind(slug, title, excerpt, bodyMd, cover, tags, author, status, publishedAt).run();
  await audit(env, ctx.session.user.id, "post_created", `${title} (${status})`);
  return back(`/admin/posts/${r.meta.last_row_id}`, status === "published" ? "Published." : "Draft saved.");
}

// ---------- site content ----------
async function contentPage(env, ctx) {
  const { results } = await env.DB.prepare("SELECT key, value FROM site_content").all();
  const ov = Object.fromEntries(results.map((r) => [r.key, r.value]));
  const groups = {};
  for (const f of SCHEMA) (groups[f.group] ||= []).push(f);
  const titles = { home: "Home page", contact: "Contact page", global: "Footer (every page)", product: "Product cards (home page)" };
  const field = (f) => {
    const v = f.key in ov ? ov[f.key] : f.def;
    const long = f.type === "text" && (f.def.length > 70 || v.length > 70);
    const input = long ? `<textarea name="k:${esc(f.key)}" rows="${Math.min(6, Math.ceil(v.length / 80) + 1)}" maxlength="2000">${esc(v)}</textarea>` : `<input type="${f.type === "number" ? "number" : "text"}" name="k:${esc(f.key)}" value="${esc(v)}" maxlength="2000"${f.type === "number" ? ' min="0"' : ""}>`;
    return `<div class="field"><label for="x">${esc(f.label.charAt(0).toUpperCase() + f.label.slice(1))}</label>${input.replace('<textarea', '<textarea aria-label="' + esc(f.label) + '"').replace('<input', '<input aria-label="' + esc(f.label) + '"')}${f.key in ov ? `<div class="def">Edited. Original: ${esc(f.def.slice(0, 120))}${f.def.length > 120 ? "..." : ""}. Clear the box to restore it.</div>` : ""}</div>`;
  };
  const body = `<h1>Site content</h1><p class="muted">Edit the words on the home page, contact page, footer and product cards. Changes go live immediately. Clear a box to restore the original text. Layout and photos are changed by the developer.</p>
<form method="post" action="/admin/content">${csrfField(ctx.session)}${Object.entries(groups).map(([g, fs]) => `<div class="fieldgroup"><h2>${esc(titles[g] || g)}</h2>${fs.map(field).join("")}</div>`).join("")}<p style="margin-top:22px;position:sticky;bottom:12px"><button class="btn" type="submit">Save changes</button></p></form>`;
  return shell({ ...ctx, body, title: "Site content" });
}

async function contentSave(env, ctx, f) {
  const stmts = [];
  let n = 0, bad = "";
  for (const field of SCHEMA) {
    const raw = f.get("k:" + field.key);
    if (raw === null) continue;
    const v = String(raw).trim().slice(0, 2000);
    if (v === "" || v === field.def) { stmts.push(env.DB.prepare("DELETE FROM site_content WHERE key = ?").bind(field.key)); continue; }
    if (field.type === "href" && !SAFE_HREF.test(v)) { bad = `"${field.label}" must start with /, #, https://, mailto: or tel:.`; break; }
    if (field.type === "number" && !/^\d{1,9}$/.test(v)) { bad = `"${field.label}" must be a whole number.`; break; }
    stmts.push(env.DB.prepare("INSERT INTO site_content (key, value, updated_by) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now'), updated_by = excluded.updated_by").bind(field.key, v, ctx.session.user.id));
    n++;
  }
  if (bad) return back("/admin/content", "", bad);
  if (stmts.length) await env.DB.batch(stmts);
  await audit(env, ctx.session.user.id, "content_saved", `${n} fields customised`);
  return back("/admin/content", "Saved. The live site is updated.");
}

// ---------- media ----------
function sniff(b) {
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return ["image/png", "png"];
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return ["image/jpeg", "jpg"];
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38) return ["image/gif", "gif"];
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return ["image/webp", "webp"];
  return null;
}

async function mediaUpload(request, env, ctx, f) {
  const ajax = request.headers.get("x-requested-with") === "fetch";
  const fail = (m) => (ajax ? jsonResponse({ error: m }, 400) : back("/admin/media", "", m));
  const file = f.get("file");
  if (!file || typeof file === "string" || !file.size) return fail("Choose an image first.");
  if (file.size > MAX_IMG) return fail("Image is larger than 5 MB. Shrink it and try again.");
  if (!env.MEDIA) return fail("Media storage is not configured yet.");
  const buf = await file.arrayBuffer();
  const kind = sniff(new Uint8Array(buf.slice(0, 16)));
  if (!kind) return fail("Only PNG, JPEG, GIF or WebP images are allowed.");
  const key = `${new Date().getUTCFullYear()}/${A.randomToken(9)}.${kind[1]}`;
  await env.MEDIA.put(key, buf, { httpMetadata: { contentType: kind[0] } });
  await env.DB.prepare("INSERT INTO media (key, filename, content_type, size, uploaded_by) VALUES (?, ?, ?, ?, ?)").bind(key, String(file.name || "image").slice(0, 120), kind[0], file.size, ctx.session.user.id).run();
  await audit(env, ctx.session.user.id, "media_uploaded", key);
  return ajax ? jsonResponse({ url: `/media/${key}` }) : back("/admin/media", "Uploaded.");
}

async function mediaPage(env, ctx) {
  const { results } = await env.DB.prepare("SELECT key, filename, size, created_at FROM media ORDER BY created_at DESC LIMIT 80").all();
  const body = `<h1>Media</h1><p class="muted">Upload images, then use the link in a post. PNG, JPEG, GIF or WebP, up to 5 MB.</p>
<form method="post" action="/admin/media/upload" enctype="multipart/form-data" class="card row" style="margin:14px 0">${csrfField(ctx.session)}<input type="file" name="file" accept="image/png,image/jpeg,image/gif,image/webp" required><button class="btn" type="submit">Upload</button></form>
<div class="mediagrid">${results.map((m) => `<div class="card"><img src="/media/${esc(m.key)}" alt="" loading="lazy"><div class="mono" style="margin:6px 0">/media/${esc(m.key)}</div><div class="muted">${esc(m.filename)} &middot; ${Math.round(m.size / 1024)} KB</div><form method="post" action="/admin/media/delete" data-confirm="Delete this image? Posts using it will lose the picture.">${csrfField(ctx.session)}<input type="hidden" name="key" value="${esc(m.key)}"><button class="btn bad sm" type="submit" style="margin-top:6px">Delete</button></form></div>`).join("") || `<p class="muted">No images yet.</p>`}</div>`;
  return shell({ ...ctx, body, title: "Media" });
}

// ---------- team & account ----------
async function teamPage(env, ctx, url, link = "") {
  const { results } = await env.DB.prepare("SELECT id, email, name, role, created_at FROM users ORDER BY id").all();
  const body = `<h1>Team</h1><p class="muted">Admins manage people. Editors can write posts, edit site text and upload media.</p>
${link ? `<div class="flash ok" style="word-break:break-all">Share this one-time link with the new person. It works once and expires in 24 hours:<br><b class="mono">${esc(link)}</b></div>` : ""}
<table style="margin:14px 0"><tr><th>Name</th><th>Email</th><th>Role</th><th></th></tr>${results.map((u) => `<tr><td>${esc(u.name)}</td><td>${esc(u.email)}</td><td>${esc(u.role)}</td><td>${u.id === ctx.session.user.id ? '<span class="muted small">you</span>' : `<form method="post" action="/admin/team/remove" data-confirm="Remove this person?">${csrfField(ctx.session)}<input type="hidden" name="id" value="${u.id}"><button class="btn bad sm" type="submit">Remove</button></form>`}</td></tr>`).join("")}</table>
<h2>Invite someone</h2><form method="post" action="/admin/team/invite" class="card row">${csrfField(ctx.session)}<select name="role" aria-label="Role"><option value="editor">Editor</option><option value="admin">Admin</option></select><button class="btn" type="submit">Create invite link</button></form>`;
  return shell({ ...ctx, body, title: "Team" });
}

function accountPage(ctx, flash) {
  const body = `<h1>My account</h1><p class="muted">${esc(ctx.session.user.email)} &middot; ${esc(ctx.session.user.role)}</p><form method="post" action="/admin/account" class="card" style="max-width:420px;margin-top:16px">${csrfField(ctx.session)}<label for="c">Current password</label><input id="c" type="password" name="current" autocomplete="current-password" required><label for="n">New password (10 characters or more)</label><input id="n" type="password" name="password" autocomplete="new-password" minlength="10" required><label for="n2">Repeat new password</label><input id="n2" type="password" name="password2" autocomplete="new-password" required><p style="margin-top:18px"><button class="btn" type="submit">Change password</button></p></form>`;
  return shell({ ...ctx, body, title: "My account", flash });
}

// ---------- router ----------
export async function handleAdmin(request, env, url) {
  if (!env.DB) return new Response("Admin is not configured.", { status: 503 });
  const path = url.pathname.replace(/\/+$/, "") || "/admin";
  const method = request.method;
  try {
    if (path === "/admin/login") return method === "POST" ? loginPost(request, env) : loginPage();
    if (path === "/admin/setup") return method === "POST" ? setupPost(request, env) : setupGet(env, url);

    const session = await A.getSession(env.DB, request);
    if (!session) return redirect("/admin/login", 303);
    const ctx = { session, path, nonceVal: nonce(), flash: flashOf(url) };

    if (method === "POST") {
      if (!A.originOk(request)) return forbidden();
      if (path === "/admin/preview") {
        if (!A.csrfOk(session, request.headers.get("x-csrf") || "")) return forbidden();
        const { md } = await request.json().catch(() => ({}));
        return jsonResponse({ html: renderMarkdown(String(md || "").slice(0, 200000)) });
      }
      const f = await request.formData();
      if (!A.csrfOk(session, f)) return forbidden();
      if (path === "/admin/logout") { await A.destroySession(env.DB, request); return redirect("/admin/login", 303, { "set-cookie": A.clearCookie() }); }
      if (path === "/admin/posts/save") return postSave(env, ctx, f);
      if (path === "/admin/posts/delete") {
        const id = Number(f.get("id")) || 0;
        await env.DB.prepare("DELETE FROM posts WHERE id = ?").bind(id).run();
        await audit(env, session.user.id, "post_deleted", String(id));
        return back("/admin/posts", "Post deleted.");
      }
      if (path === "/admin/content") return contentSave(env, ctx, f);
      if (path === "/admin/media/upload") return mediaUpload(request, env, ctx, f);
      if (path === "/admin/media/delete") {
        const key = String(f.get("key") || "");
        if (/^\d{4}\/[\w-]+\.(png|jpg|gif|webp)$/.test(key)) {
          await env.MEDIA?.delete(key);
          await env.DB.prepare("DELETE FROM media WHERE key = ?").bind(key).run();
          await audit(env, session.user.id, "media_deleted", key);
        }
        return back("/admin/media", "Image deleted.");
      }
      if (path === "/admin/account") {
        const u = await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(session.user.id).first();
        const pw = String(f.get("password") || "");
        if (!(await A.verifyPassword(String(f.get("current") || ""), u))) return back("/admin/account", "", "Current password is not right.");
        const prob = A.passwordProblem(pw);
        if (prob) return back("/admin/account", "", prob);
        if (pw !== String(f.get("password2") || "")) return back("/admin/account", "", "The two new passwords do not match.");
        const h = await A.hashPassword(pw, Number(env.AUTH_ITERATIONS) || A.DEFAULT_ITERATIONS);
        await env.DB.prepare("UPDATE users SET pw_hash=?, pw_salt=?, iterations=? WHERE id=?").bind(h.hash, h.salt, h.iterations, u.id).run();
        const keep = await A.sha256(A.parseCookies(request)[A.COOKIE] || "");
        await env.DB.prepare("DELETE FROM sessions WHERE user_id = ? AND id != ?").bind(u.id, keep).run();
        await audit(env, u.id, "password_changed");
        return back("/admin/account", "Password changed. Other sessions were signed out.");
      }
      if (path.startsWith("/admin/team")) {
        if (session.user.role !== "admin") return forbidden();
        if (path === "/admin/team/invite") {
          const role = f.get("role") === "admin" ? "admin" : "editor";
          const token = await A.createSetupToken(env.DB, role, 24);
          await audit(env, session.user.id, "invite_created", role);
          return teamPage(env, ctx, url, `${url.origin}/admin/setup?token=${token}`);
        }
        if (path === "/admin/team/remove") {
          const id = Number(f.get("id")) || 0;
          if (id === session.user.id) return back("/admin/team", "", "You cannot remove yourself.");
          await env.DB.prepare("DELETE FROM users WHERE id = ?").bind(id).run();
          await audit(env, session.user.id, "user_removed", String(id));
          return back("/admin/team", "Person removed.");
        }
      }
      return new Response("Not found", { status: 404 });
    }

    if (path === "/admin") return dashboard(env, ctx);
    if (path === "/admin/posts") return postsList(env, ctx);
    if (path === "/admin/posts/new") return postEditor(env, ctx, 0);
    const pm = path.match(/^\/admin\/posts\/(\d+)$/);
    if (pm) return (await postEditor(env, ctx, Number(pm[1]))) || new Response("Not found", { status: 404 });
    if (path === "/admin/content") return contentPage(env, ctx);
    if (path === "/admin/media") return mediaPage(env, ctx);
    if (path === "/admin/workshop") return shell({ ...ctx, body: await workshopAdminBody(env), title: "Workshop" });
    if (path === "/admin/workshop.csv") return workshopCsv(env);
    if (path === "/admin/team") return session.user.role === "admin" ? teamPage(env, ctx, url) : forbidden();
    if (path === "/admin/account") return accountPage(ctx, ctx.flash);
    return new Response("Not found", { status: 404 });
  } catch (e) {
    console.error("admin error", e?.stack || e?.message);
    return adminResponse(`<div class="login"><div class="card"><h1>Something went wrong</h1><p class="muted">Your change may not have been saved. Go back and try again. If it keeps happening, tell the developer.</p><p><a class="btn" href="/admin/">Back to dashboard</a></p></div></div>`, { title: "Error", nonceVal: nonce(), status: 500 });
  }
}
