// Free workshop registration: public form API, calendar invite, admin list and CSV export.
// One event at a time. To run the next workshop, change EVENT and deploy.
import { esc } from "../shared/html.js";

export const EVENT = {
  id: "ai-workshop-2027-01",
  title: "Get Real Work Done with AI: the STAND Method",
  // 11:00 to 12:30 Lagos time (WAT, UTC+1)
  start: "20270116T100000Z",
  end: "20270116T113000Z",
  when: "Saturday 16 January 2027, 11:00 to 12:30 WAT",
  where: "Online (Zoom)",
  closesAt: "2027-01-16T11:30:00Z",
};

export const ROLES = ["Employee", "Manager or team lead", "Business owner", "Student or graduate", "Civil servant", "Other"];

const clean = (v, n) => String(v ?? "").trim().replace(/\s+/g, " ").slice(0, n);
const emailOk = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

// The Zoom link is only given out when WORKSHOP_JOIN_URL is set (Cloudflare variable). Must be https.
export const joinUrl = (env) => (/^https:\/\/[^\s]+$/.test(String(env.WORKSHOP_JOIN_URL || "")) ? env.WORKSHOP_JOIN_URL : "");

export async function registerWorkshop(request, env) {
  let body;
  try { body = await request.json(); } catch { return json({ ok: false, error: "Invalid request." }, 400); }
  if (body.website) return json({ ok: true }); // honeypot
  if (Date.now() > Date.parse(EVENT.closesAt)) return json({ ok: false, error: "Registration has closed. The replay and the free course are at academy.zionstand.com." }, 410);
  const email = clean(body.email, 200).toLowerCase();
  const name = clean(body.name, 120);
  if (!name) return json({ ok: false, error: "Please enter your first name." }, 400);
  if (!emailOk(email)) return json({ ok: false, error: "Please enter a valid email address." }, 400);
  const phone = clean(body.phone, 30);
  if (phone && !/^\+?[0-9 ()-]{7,30}$/.test(phone)) return json({ ok: false, error: "Please enter a WhatsApp number with digits only, like +234 803 000 0000, or leave it empty." }, 400);
  if (!body.consent) return json({ ok: false, error: "Please tick the box so we can send you the joining link and reminders." }, 400);
  const role = ROLES.includes(body.role) ? body.role : "";
  const rec = {
    kind: "workshop", event: EVENT.id, email, name, phone, role,
    task: clean(body.task, 500), source: clean(body.src, 60), at: new Date().toISOString(),
  };
  if (!env.DB) return json({ ok: false, error: "Registration is not available right now. Please email info@zionstand.com." }, 503);
  await env.DB.prepare(
    `INSERT INTO event_registrations (event, email, name, phone, role, task, source, consent_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(event, email) DO UPDATE SET name=excluded.name,
       phone=CASE WHEN excluded.phone <> '' THEN excluded.phone ELSE event_registrations.phone END,
       role=CASE WHEN excluded.role <> '' THEN excluded.role ELSE event_registrations.role END,
       task=CASE WHEN excluded.task <> '' THEN excluded.task ELSE event_registrations.task END, updated_at=datetime('now')`
  ).bind(rec.event, email, name, phone, role, rec.task, rec.source, rec.at).run();
  // Optional: forward to an automation (for example Make) that sends the confirmation and reminder emails.
  if (env.LEAD_WEBHOOK) {
    await fetch(env.LEAD_WEBHOOK, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(rec) }).catch((e) => console.error("workshop webhook", e?.message));
  }
  return json({ ok: true, calendar: "/workshop/calendar.ics", join: joinUrl(env) || null });
}

const icsText = (s) => String(s).replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
// Fold lines longer than 75 octets, as the iCalendar format requires.
const fold = (line) => {
  const out = []; let cur = "";
  for (const ch of line) {
    if (new TextEncoder().encode(cur + ch).length > 74) { out.push(cur); cur = " " + ch; } else cur += ch;
  }
  out.push(cur);
  return out.join("\r\n");
};

export function workshopCalendar(env) {
  const join = joinUrl(env);
  const desc = `Free live workshop from Zionstand Academy.\n\n${join ? "Join here: " + join : "We will send your joining link by email before the day."}\n\nBring one real task from your week, and have a free AI assistant (ChatGPT, Claude, Gemini or Meta AI) open on your phone or laptop.\n\nAfter the workshop: the free course AI Literacy in 7 Days at academy.zionstand.com`;
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Zionstand//Workshop//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${EVENT.id}@zionstand.com`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "")}`,
    `DTSTART:${EVENT.start}`, `DTEND:${EVENT.end}`,
    `SUMMARY:${icsText(EVENT.title + " (free workshop)")}`,
    `DESCRIPTION:${icsText(desc)}`,
    `LOCATION:${icsText(join || EVENT.where)}`,
    join ? `URL:${join}` : "URL:https://zionstand.com/workshop/",
    "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Free AI workshop tomorrow at 11:00", "TRIGGER:-P1D", "END:VALARM",
    "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Free AI workshop starts in 1 hour", "TRIGGER:-PT1H", "END:VALARM",
    "END:VEVENT", "END:VCALENDAR",
  ];
  return new Response(lines.map(fold).join("\r\n") + "\r\n", {
    headers: {
      "content-type": "text/calendar; charset=utf-8",
      "content-disposition": 'attachment; filename="zionstand-ai-workshop.ics"',
      "cache-control": "no-store",
    },
  });
}

// ---------- admin ----------
async function rows(env) {
  const { results } = await env.DB.prepare(
    "SELECT name, email, phone, role, task, source, created_at FROM event_registrations WHERE event = ? ORDER BY created_at DESC"
  ).bind(EVENT.id).all();
  return results;
}

export async function workshopAdminBody(env) {
  const list = await rows(env);
  const withPhone = list.filter((r) => r.phone).length;
  const byRole = {};
  for (const r of list) byRole[r.role || "Not given"] = (byRole[r.role || "Not given"] || 0) + 1;
  const roleText = Object.entries(byRole).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${esc(k)}: ${v}`).join(" &middot; ");
  return `<div class="row sb"><h1>Workshop registrations</h1><a class="btn" href="/admin/workshop.csv">Download CSV</a></div>
<p class="muted">${esc(EVENT.title)} &middot; ${esc(EVENT.when)} &middot; public page <a href="/workshop/" target="_blank" rel="noopener">/workshop/</a></p>
<div class="grid g3" style="margin:16px 0"><div class="card stat"><b>${list.length}</b>registered</div><div class="card stat"><b>${withPhone}</b>gave a WhatsApp number</div><div class="card stat small">${roleText || "No registrations yet."}</div></div>
<table><tr><th>Name</th><th>Email</th><th>WhatsApp</th><th>Role</th><th>Task they want help with</th><th>Registered (UTC)</th></tr>${list
    .slice(0, 500)
    .map((r) => `<tr><td>${esc(r.name)}</td><td class="mono">${esc(r.email)}</td><td class="mono">${esc(r.phone)}</td><td>${esc(r.role)}</td><td class="small">${esc(r.task)}</td><td class="small">${esc(r.created_at)}</td></tr>`)
    .join("") || `<tr><td colspan="6" class="muted">No registrations yet.</td></tr>`}</table>
${list.length > 500 ? `<p class="muted small">Showing the newest 500. The CSV has all ${list.length}.</p>` : ""}`;
}

// Prefix cells that a spreadsheet would run as a formula.
const csvCell = (v) => {
  let s = String(v ?? "");
  if (/^[=+\-@\t\r]/.test(s) && !/^\+[0-9 ()-]+$/.test(s)) s = "'" + s; // phone numbers like +234 stay as they are
  return `"${s.replace(/"/g, '""')}"`;
};

export async function workshopCsv(env) {
  const list = await rows(env);
  const head = ["first_name", "email", "whatsapp", "role", "task", "source", "registered_utc"];
  const body = list.map((r) => [r.name, r.email, r.phone, r.role, r.task, r.source, r.created_at].map(csvCell).join(","));
  return new Response("\uFEFF" + [head.join(","), ...body].join("\r\n") + "\r\n", {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${EVENT.id}-registrations.csv"`,
      "cache-control": "no-store",
      "x-robots-tag": "noindex",
    },
  });
}
