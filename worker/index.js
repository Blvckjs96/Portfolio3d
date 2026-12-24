// One Worker: static assets are served by the platform; this code only handles /api/*.
const LIMIT = 5;
const WINDOW_MS = 15 * 60 * 1000;
const LEAD_TYPES = ["job", "client", "other"];
const STATUSES = ["new", "approved", "replied", "archived"];

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store", "x-content-type-options": "nosniff" } });

const isLine = (v, max) => typeof v === "string" && v.trim().length > 0 && v.length <= max && !/[\r\n]/.test(v);
const EMAIL_RE = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/;

async function sha256(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Count this IP's hits in the window and record the new one. Returns true when over the limit.
async function overLimit(env, ip) {
  const ipHash = await sha256(ip);
  const now = Date.now();
  await env.DB.prepare("DELETE FROM rate_hits WHERE ts < ?").bind(now - WINDOW_MS).run();
  const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM rate_hits WHERE ip_hash = ?").bind(ipHash).first();
  if (row.n >= LIMIT) return true;
  await env.DB.prepare("INSERT INTO rate_hits (ip_hash, ts) VALUES (?, ?)").bind(ipHash, now).run();
  return false;
}

async function turnstileOk(env, token, ip) {
  if (!env.TURNSTILE_SECRET) { // no secret: refuse, the form never runs without the check
    console.error("TURNSTILE_SECRET is not set: contact form refuses every message");
    return false;
  }
  if (typeof token !== "string" || !token) return false;
  const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body: new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: token, remoteip: ip }),
  });
  return Boolean((await res.json()).success);
}

// Notification goes to the owner only. Returns 'sent' | 'mock' | 'failed'. No key = mock, never pretends to send.
async function notifyOwner(env, lead) {
  const { RESEND_API_KEY, CONTACT_TO_EMAIL, CONTACT_FROM_EMAIL } = env;
  if (!RESEND_API_KEY || !CONTACT_TO_EMAIL || !CONTACT_FROM_EMAIL) {
    console.log(`[mock-notify] lead ${lead.id} (${lead.lead_type}) stored; no email provider configured`);
    return "mock";
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${RESEND_API_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({
        from: CONTACT_FROM_EMAIL,
        to: [CONTACT_TO_EMAIL],
        reply_to: lead.email, // header only: lets the owner reply by hand; nothing is sent to this address
        subject: `New ${lead.lead_type} lead from ${lead.name}`,
        text: `${lead.name} <${lead.email}>${lead.company ? `\nCompany: ${lead.company}` : ""}\nType: ${lead.lead_type}\n\n${lead.message}`,
      }),
    });
    return res.ok ? "sent" : "failed";
  } catch {
    return "failed";
  }
}

async function handleContact(request, env) {
  const ip = request.headers.get("cf-connecting-ip") || "unknown";
  if ((request.headers.get("content-type") || "").split(";")[0] !== "application/json") return json({ error: "Invalid request." }, 415);
  const raw = await request.text();
  if (raw.length > 16 * 1024) return json({ error: "Request too large." }, 413);
  let body;
  try { body = JSON.parse(raw); } catch { return json({ error: "Invalid request." }, 400); }
  if (!body || typeof body !== "object") return json({ error: "Invalid request." }, 400);

  if (body.hp_url) return json({ success: true }); // honeypot: pretend it worked, store nothing

  if (await overLimit(env, ip)) return json({ error: "Too many requests, please try again later." }, 429);

  // Wire format (from_name/from_email) matches the Render server, so one frontend works against both until cutover.
  const { from_name: name, from_email: email, company, lead_type, message } = body;
  const leadType = lead_type ?? "other";
  if (
    !isLine(name, 100) ||
    !isLine(email, 254) || !EMAIL_RE.test(email) ||
    !(company == null || company === "" || isLine(company, 100)) ||
    !LEAD_TYPES.includes(leadType) ||
    typeof message !== "string" || !message.trim() || message.length > 3000
  ) {
    return json({ error: "Please check your name, email and message (up to 3000 characters)." }, 400);
  }
  if (!(await turnstileOk(env, body.turnstile_token, ip))) return json({ error: "Verification failed. Please try again." }, 400);

  // Store first: the lead must exist before anyone is notified.
  const lead = { id: crypto.randomUUID(), name, email, company: company || null, lead_type: leadType, message };
  try {
    await env.DB.prepare("INSERT INTO leads (id, name, email, company, lead_type, message) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(lead.id, lead.name, lead.email, lead.company, lead.lead_type, lead.message).run();
  } catch (err) {
    console.error("lead insert failed:", err.message);
    return json({ error: "The contact form is unavailable right now." }, 503);
  }

  const notify = await notifyOwner(env, lead);
  try {
    await env.DB.prepare("UPDATE leads SET notify_status = ? WHERE id = ?").bind(notify, lead.id).run();
  } catch (err) {
    console.error("notify_status update failed:", err.message); // the lead is stored: still a success for the sender
  }
  return json({ success: true });
}

async function timingSafeEqual(a, b) {
  const [ha, hb] = await Promise.all([sha256(a), sha256(b)]);
  let diff = 0;
  for (let i = 0; i < ha.length; i++) diff |= ha.charCodeAt(i) ^ hb.charCodeAt(i);
  return diff === 0;
}

async function handleAdmin(request, env, url) {
  if (!env.ADMIN_SECRET) return json({ error: "Admin is not configured." }, 503);
  const token = (request.headers.get("authorization") || "").replace(/^Bearer /, "");
  if (!(await timingSafeEqual(token, env.ADMIN_SECRET))) return json({ error: "Unauthorized." }, 401);

  if (url.pathname === "/api/admin/leads" && request.method === "GET") {
    const { results } = await env.DB.prepare("SELECT * FROM leads ORDER BY created_at DESC LIMIT 200").all();
    return json({ leads: results });
  }
  const m = url.pathname.match(/^\/api\/admin\/leads\/([0-9a-f-]{36})$/);
  if (m && request.method === "PATCH") {
    let body;
    try { body = await request.json(); } catch { return json({ error: "Invalid request." }, 400); }
    if (!STATUSES.includes(body?.status)) return json({ error: "Invalid status." }, 400);
    const res = await env.DB.prepare(
      "UPDATE leads SET status = ?1, approved_at = CASE WHEN ?1 = 'approved' THEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now') ELSE approved_at END WHERE id = ?2",
    ).bind(body.status, m[1]).run();
    return res.meta.changes ? json({ success: true }) : json({ error: "Not found." }, 404);
  }
  return json({ error: "Not found." }, 404);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/contact" && request.method === "POST") {
      // D1 or Turnstile being down must reach the form as JSON it can show, not as a platform error page
      try { return await handleContact(request, env); } catch (err) {
        console.error("contact failed:", err.message);
        return json({ error: "The contact form is unavailable right now." }, 503);
      }
    }
    if (url.pathname.startsWith("/api/admin/")) return handleAdmin(request, env, url);
    if (url.pathname.startsWith("/api/")) return json({ error: "Not found." }, 404);
    return env.ASSETS.fetch(request);
  },
};
