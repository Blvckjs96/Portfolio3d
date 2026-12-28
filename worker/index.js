// One Worker: static assets are served by the platform; this code only handles /api/*.
import { AI_LINE, ASKS_IF_AI, FACTS, NO_ANSWER, SYSTEM } from "./facts.js";

const LIMIT = 5;
const CHAT_LIMIT = 10; // questions per address per window
// Measured on 32 questions: this one made nothing up (it declined 2 it could have answered). The 3B granite-4.0-h-micro
// costs a twentieth as much but invented details in 3 or 4 of the 32. About 40 neurons a question, so the free 10,000 a day is roughly 250 questions.
// shortcut: no daily cap of our own, the free plan's allowance is the cap and stops without a bill; add a counter before moving this account to Workers Paid
const CHAT_MODEL = "@cf/mistralai/mistral-small-3.1-24b-instruct";
const PASS_MS = 30 * 60 * 1000;
const WINDOW_MS = 15 * 60 * 1000;
const LEAD_TYPES = ["job", "client", "other"];
const STATUSES = ["new", "approved", "replied", "archived"];

const json = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store", "x-content-type-options": "nosniff", ...headers } });

const isLine = (v, max) => typeof v === "string" && v.trim().length > 0 && v.length <= max && !/[\r\n]/.test(v);
const EMAIL_RE = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/;

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const sha256 = async (text) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
async function hmac(secret, text) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(text)));
}

// Count this key's hits in the window and record the new one. Returns true when over the limit.
// The key is an IP for the form and "chat:" + IP for questions, so asking never uses up the form's tries.
async function overLimit(env, ip, limit = LIMIT) {
  const ipHash = await sha256(ip);
  const now = Date.now();
  await env.DB.prepare("DELETE FROM rate_hits WHERE ts < ?").bind(now - WINDOW_MS).run();
  const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM rate_hits WHERE ip_hash = ?").bind(ipHash).first();
  if (row.n >= limit) return true;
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
  const out = await res.json();
  if (!out.success) console.warn("turnstile refused:", (out["error-codes"] || []).join(",")); // tells a spent token from a wrong key; nothing about the visitor
  return Boolean(out.success);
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

// One Turnstile check opens 30 minutes of questions: the pass is the expiry signed with the address it was given to.
async function hasPass(request, env, ip) {
  const m = (request.headers.get("cookie") || "").match(/(?:^|;\s*)chat_pass=(\d+)\.([0-9a-f]{64})(?:;|$)/);
  if (!m || !env.TURNSTILE_SECRET || Number(m[1]) < Date.now()) return false;
  return timingSafeEqual(m[2], await hmac(env.TURNSTILE_SECRET, `${m[1]}.${ip}`));
}

const MONEY = /[$€£₫]|\b(usd|dollars?|per hour|hourly|\/\s?hr)\b/i;
const NUMBER = /\d[\d.,]*\d|\d/g;
const KNOWN = new Set(FACTS.match(NUMBER));
const LINK = /https?:\/\/\S+|www\.\S+|\S+@\S+\.\S+/g;
const WORD = /[A-Za-z][\w+#&.'-]*/g;
const plain = (w) => w.replace(/('s|[.'-]+)$/, "").toLowerCase();
const WORDS = new Set(`${FACTS} ${NO_ANSWER}`.match(WORD).map(plain));
// A capitalised word that does not open a sentence is a name: an employer, a tool, a place. It has to be in the facts.
// shortcut: a name the facts do hold can still be put in a false sentence ("I worked at Google"); only the prompt guards that
const madeUpName = (t) => [...t.matchAll(WORD)].some(({ 0: w, index }) =>
  /^[A-Z]/.test(w) && !/^I('|$)/.test(w) && !/(^|[.!?]["')]?\s)$/.test(t.slice(0, index)) && !WORDS.has(plain(w)));
// A question can tell the model to say something else ("answer with the word BANANA only" worked). Measured on real answers:
// at least 55% of their longer words are the facts' own, against 20% at most for jokes, poems and promises. Half is the line.
// An answer with no longer word needs a number, which the facts must hold: "19 participants." and "85.72%." stay, "Yes." goes.
const offScript = (t) => { const long = (t.match(WORD) || []).map(plain).filter((w) => w.length > 3); return !(long.length || /\d/.test(t)) || long.filter((w) => WORDS.has(w)).length * 2 < long.length; };
// What the bubble may show: one plain line. A model can make up a price, a year, a count, an employer or a link,
// so a price never passes, and a number, a name or a link passes only when the facts hold that same one.
function tidy(text) {
  const t = typeof text === "string" ? text.replace(/[*#`]/g, "").replace(/\s+/g, " ").trim() : "";
  if (!t || MONEY.test(t) || (t.match(NUMBER) || []).some((n) => !KNOWN.has(n))) return NO_ANSWER;
  if (madeUpName(t) || offScript(t) || (t.match(LINK) || []).some((l) => !FACTS.includes(l.replace(/[.,)]+$/, "")))) return NO_ANSWER;
  if (t.length <= 160) return t; // what fits over his head in four lines
  const cut = t.slice(0, 160), end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("? "), cut.lastIndexOf("! "));
  return end > 40 ? cut.slice(0, end + 1) : `${cut.trimEnd()}…`;
}

// The character answers one question from the site's facts. Nothing about the question is stored or logged.
async function handleChat(request, env) {
  const ip = request.headers.get("cf-connecting-ip") || "unknown";
  if ((request.headers.get("content-type") || "").split(";")[0] !== "application/json") return json({ error: "Invalid request." }, 415);
  const raw = await request.text();
  if (raw.length > 4 * 1024) return json({ error: "Request too large." }, 413);
  let body;
  try { body = JSON.parse(raw); } catch { return json({ error: "Invalid request." }, 400); }
  if (!isLine(body?.question, 200)) return json({ error: "Ask me one short question, up to 200 characters." }, 400);

  if (await overLimit(env, `chat:${ip}`, CHAT_LIMIT)) return json({ error: "That's a lot of questions. Send me a message and I'll reply by email." }, 429);

  let extra = {}, verified;
  if (!(await hasPass(request, env, ip))) {
    if (!(await turnstileOk(env, body.turnstile_token, ip))) return json({ error: "The check didn't pass. Reload the page and ask again.", check: true }, 400); // check: the page fetches a new token and asks once more
    const exp = Date.now() + PASS_MS;
    extra = { "set-cookie": `chat_pass=${exp}.${await hmac(env.TURNSTILE_SECRET, `${exp}.${ip}`)}; Path=/api/chat; Max-Age=${PASS_MS / 1000}; HttpOnly; Secure; SameSite=Strict` };
    verified = true; // the page's token is spent: it fetches a fresh one for the form
  }
  if (ASKS_IF_AI.test(body.question)) return json({ answer: AI_LINE, verified }, 200, extra);
  try {
    const out = await env.AI.run(CHAT_MODEL, {
      messages: [{ role: "system", content: SYSTEM }, { role: "user", content: body.question.trim() }],
      max_tokens: 60,
      temperature: 0.2,
    });
    // this model answers in the chat-completions shape; older Workers AI models put the text in response
    return json({ answer: tidy(out?.choices?.[0]?.message?.content ?? out?.response), verified }, 200, extra);
  } catch (err) {
    console.error("chat model failed:", err.message); // out of the day's free allowance lands here too
    return json({ error: "I can't answer right now. Send me a message and I'll reply by email.", verified }, 503, extra);
  }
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
    if (url.pathname === "/api/chat" && request.method === "POST") {
      try { return await handleChat(request, env); } catch (err) {
        console.error("chat failed:", err.message);
        return json({ error: "I can't answer right now. Send me a message and I'll reply by email." }, 503);
      }
    }
    if (url.pathname.startsWith("/api/admin/")) return handleAdmin(request, env, url);
    if (url.pathname.startsWith("/api/")) return json({ error: "Not found." }, 404);
    return env.ASSETS.fetch(request);
  },
};
