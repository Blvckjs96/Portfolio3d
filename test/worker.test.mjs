// Runs the Worker against a real local D1 (miniflare via wrangler's getPlatformProxy). No network, no real email.
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getPlatformProxy } from "wrangler";
import { mySocials } from "../src/constants/index.js";
import worker from "../worker/index.js";

const MIGRATIONS = ["0001_leads.sql", "0002_rate_hits.sql"];
let proxy, dir, env;
let realFetch, outbound;

before(async () => {
  dir = mkdtempSync(join(tmpdir(), "d1-"));
  // remoteBindings off: the AI binding would otherwise open a session with Cloudflare, which needs a login CI does not have. The tests give the Worker their own model
  proxy = await getPlatformProxy({ configPath: "wrangler.jsonc", persist: { path: dir }, remoteBindings: false });
  for (const f of MIGRATIONS) {
    const sql = readFileSync(new URL(`../migrations/${f}`, import.meta.url), "utf8");
    // D1 exec wants one statement per line: collapse each statement.
    for (const stmt of sql.split(";").map((s) => s.replace(/--.*$/gm, "").replace(/\s+/g, " ").trim()).filter(Boolean)) {
      await proxy.env.DB.prepare(stmt).run();
    }
  }
  realFetch = globalThis.fetch;
});
after(async () => { globalThis.fetch = realFetch; await proxy.dispose(); rmSync(dir, { recursive: true, force: true }); });

beforeEach(async () => {
  await proxy.env.DB.prepare("DELETE FROM leads").run();
  await proxy.env.DB.prepare("DELETE FROM rate_hits").run();
  env = { DB: proxy.env.DB, ADMIN_SECRET: "test-admin-secret", TURNSTILE_SECRET: "ts_secret", ASSETS: { fetch: () => new Response("asset") } };
  outbound = [];
  // Turnstile says yes by default and is not counted: outbound holds the email calls only
  globalThis.fetch = async (url, init) => {
    if (String(url).includes("/turnstile/")) return new Response(JSON.stringify({ success: true }));
    outbound.push({ url: String(url), init });
    return new Response("{}", { status: 200 });
  };
});

const post = (body, ip = "1.1.1.1") =>
  worker.fetch(new Request("https://x.test/api/contact", {
    method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": ip }, body: typeof body === "string" ? body : JSON.stringify(body),
  }), env);
const good = { from_name: "Ada Lovelace", from_email: "ada@example.com", lead_type: "client", message: "Need a RAG prototype.", turnstile_token: "tok" };
const count = async () => (await env.DB.prepare("SELECT COUNT(*) n FROM leads").first()).n;

test("valid lead is stored in D1 with status new, mock notify, no outbound calls", async () => {
  const res = await post({ ...good, company: "Analytical Engines" });
  assert.equal(res.status, 200);
  const row = await env.DB.prepare("SELECT * FROM leads").first();
  assert.equal(row.email, "ada@example.com");
  assert.equal(row.company, "Analytical Engines");
  assert.equal(row.lead_type, "client");
  assert.equal(row.status, "new");
  assert.equal(row.ai_draft, null);
  assert.equal(row.approved_at, null);
  assert.equal(row.notify_status, "mock"); // no provider key: must say mock, not sent
  assert.equal(outbound.length, 0);
});

test("with provider env: exactly one email, to the owner only, never to the visitor", async () => {
  env = { ...env, RESEND_API_KEY: "re_test", CONTACT_TO_EMAIL: "owner@example.com", CONTACT_FROM_EMAIL: "site@example.com" };
  const res = await post({ ...good, cc: "evil@example.com", to: "evil@example.com" });
  assert.equal(res.status, 200);
  assert.equal(outbound.length, 1);
  const sent = JSON.parse(outbound[0].init.body);
  assert.deepEqual(sent.to, ["owner@example.com"]);
  assert.equal(sent.cc, undefined);
  assert.ok(!JSON.stringify(sent.to).includes("ada@example.com"));
  assert.ok(sent.text.includes("Need a RAG prototype."));
  assert.equal((await env.DB.prepare("SELECT notify_status s FROM leads").first()).s, "sent");
});

test("lead is stored even when the email provider fails", async () => {
  env = { ...env, RESEND_API_KEY: "re_test", CONTACT_TO_EMAIL: "o@example.com", CONTACT_FROM_EMAIL: "s@example.com" };
  const turnstile = globalThis.fetch;
  globalThis.fetch = async (url) => (String(url).includes("resend.com") ? new Response("no", { status: 500 }) : turnstile(url));
  assert.equal((await post(good)).status, 200);
  assert.equal((await env.DB.prepare("SELECT notify_status s FROM leads").first()).s, "failed");
});

test("bad input is rejected and nothing is stored", async () => {
  const bad = [
    { ...good, from_email: "not-an-email" },
    { ...good, from_name: "Ada\r\nBcc: x@y.z" },
    { ...good, from_name: "x".repeat(101) },
    { ...good, message: "x".repeat(3001) },
    { ...good, message: "   " },
    { ...good, lead_type: "spam" },
    { ...good, company: "c\nd" },
  ];
  // Rejected requests still count toward the limit, so each probe uses its own IP.
  let n = 0;
  const ip = () => `9.9.9.${++n}`;
  for (const b of bad) assert.equal((await post(b, ip())).status, 400, JSON.stringify(b).slice(0, 60));
  assert.equal((await post("{nope", ip())).status, 400);
  assert.equal((await post("x".repeat(17 * 1024), ip())).status, 413);
  assert.equal(await count(), 0);
});

test("honeypot pretends success and stores nothing", async () => {
  const res = await post({ ...good, hp_url: "http://spam" });
  assert.equal(res.status, 200);
  assert.equal(await count(), 0);
});

test("rate limit is per IP: 5 per window, a different IP has its own bucket", async () => {
  for (let i = 0; i < 5; i++) assert.equal((await post(good, "2.2.2.2")).status, 200);
  assert.equal((await post(good, "2.2.2.2")).status, 429);
  assert.equal((await post(good, "3.3.3.3")).status, 200);
  assert.equal(await count(), 6);
});

test("turnstile: no secret, no token or a failed check all refuse the message", async () => {
  assert.equal((await post({ ...good, turnstile_token: undefined }, "4.4.4.4")).status, 400);
  globalThis.fetch = async () => new Response(JSON.stringify({ success: false }));
  assert.equal((await post(good, "6.6.6.6")).status, 400);
  env = { ...env, TURNSTILE_SECRET: undefined };
  assert.equal((await post(good, "7.7.7.7")).status, 400);
  assert.equal(await count(), 0);
});

test("when Turnstile or D1 is down the form gets a JSON 503 and nothing is stored", async () => {
  globalThis.fetch = async () => { throw new Error("network down"); };
  const res = await post(good);
  assert.equal(res.status, 503);
  assert.match((await res.json()).error, /unavailable/);
  assert.equal(await count(), 0);
  const noDb = { ...env, DB: { prepare: () => { throw new Error("D1 down"); } } };
  const res2 = await worker.fetch(new Request("https://x.test/api/contact", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(good) }), noDb);
  assert.equal(res2.status, 503);
  assert.match((await res2.json()).error, /unavailable/);
});

test("admin: needs the secret; lists leads; approving sets approved_at", async () => {
  await post(good);
  const call = (path, init = {}, token = "test-admin-secret") =>
    worker.fetch(new Request("https://x.test" + path, { ...init, headers: { authorization: `Bearer ${token}`, "content-type": "application/json" } }), env);
  assert.equal((await call("/api/admin/leads", {}, "wrong")).status, 401);
  assert.equal((await worker.fetch(new Request("https://x.test/api/admin/leads"), env)).status, 401);
  const { leads } = await (await call("/api/admin/leads")).json();
  assert.equal(leads.length, 1);
  const patch = (status) => call(`/api/admin/leads/${leads[0].id}`, { method: "PATCH", body: JSON.stringify({ status }) });
  assert.equal((await patch("bogus")).status, 400);
  assert.equal((await patch("approved")).status, 200);
  const after = await env.DB.prepare("SELECT status, approved_at FROM leads").first();
  assert.equal(after.status, "approved");
  assert.ok(after.approved_at);
  assert.equal(outbound.length, 0); // approving sends nothing in Phase 1
  env = { ...env, ADMIN_SECRET: undefined };
  assert.equal((await call("/api/admin/leads")).status, 503);
});

test("unknown /api path 404; other paths go to assets", async () => {
  assert.equal((await worker.fetch(new Request("https://x.test/api/nope"), env)).status, 404);
  assert.equal(await (await worker.fetch(new Request("https://x.test/"), env)).text(), "asset");
});

// --- /api/chat: the character answers from the site's facts ---
let asked;
const model = (reply) => ({ run: async (name, input) => { asked.push({ name, input }); if (reply instanceof Error) throw reply; return { response: reply }; } });
const ask = (body, { ip = "1.1.1.1", cookie } = {}) =>
  worker.fetch(new Request("https://x.test/api/chat", {
    method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": ip, ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body),
  }), env);
const passOf = (res) => (res.headers.get("set-cookie") || "").split(";")[0];
beforeEach(() => { asked = []; env = { ...env, AI: model("I build full-stack web apps with React and Node.js.") }; });

test("chat: a checked visitor gets the model's answer, and the model is given only the site's facts", async () => {
  const res = await ask({ question: "What do you build?", turnstile_token: "tok" });
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.answer, "I build full-stack web apps with React and Node.js.");
  assert.equal(data.verified, true);
  assert.match(res.headers.get("set-cookie"), /^chat_pass=\d+\.[0-9a-f]{64}; Path=\/api\/chat; Max-Age=1800; HttpOnly; Secure; SameSite=Strict$/);
  assert.equal(asked.length, 1);
  const { messages, max_tokens } = asked[0].input;
  assert.equal(messages[0].role, "system");
  for (const fact of ["Texas A&M University", "Argo", "SuperINTRO", "I work remotely from Texas."]) assert.ok(messages[0].content.includes(fact), fact);
  assert.deepEqual(messages[1], { role: "user", content: "What do you build?" });
  assert.ok(max_tokens <= 100);
  assert.equal(outbound.length, 0); // nothing is emailed or stored for a question
  assert.equal(await count(), 0);
});

test("chat: no check and no pass is refused before the model runs", async () => {
  assert.equal((await ask({ question: "What do you build?" })).status, 400);
  env = { ...env, TURNSTILE_SECRET: undefined };
  assert.equal((await ask({ question: "What do you build?", turnstile_token: "tok" })).status, 400);
  assert.equal(asked.length, 0);
});

test("chat: the pass from one check covers later questions from the same address only", async () => {
  const cookie = passOf(await ask({ question: "Hi?", turnstile_token: "tok" }));
  const again = await ask({ question: "Where did you study?" }, { cookie });
  assert.equal(again.status, 200);
  assert.equal((await again.json()).verified, undefined); // no token was spent this time
  assert.equal(again.headers.get("set-cookie"), null);
  assert.equal((await ask({ question: "Hi?" }, { cookie, ip: "9.9.9.9" })).status, 400);
  const [exp, sig] = cookie.slice("chat_pass=".length).split(".");
  assert.equal((await ask({ question: "Hi?" }, { cookie: `chat_pass=${Number(exp) + 60000}.${sig}` })).status, 400); // a later expiry needs a new signature
  assert.equal((await ask({ question: "Hi?" }, { cookie: `chat_pass=${Date.now() - 1}.${sig}` })).status, 400);
  assert.equal(asked.length, 2);
});

test("chat: a question must be one short line", async () => {
  for (const question of ["", "   ", "x".repeat(201), "two\nlines", 5, undefined]) {
    assert.equal((await ask({ question, turnstile_token: "tok" })).status, 400, String(question).slice(0, 12));
  }
  assert.equal(asked.length, 0);
});

test("chat: 10 questions per window per address, and they do not use up the contact form's limit", async () => {
  for (let i = 0; i < 10; i++) assert.equal((await ask({ question: "Hi?", turnstile_token: "tok" })).status, 200);
  assert.equal((await ask({ question: "Hi?", turnstile_token: "tok" })).status, 429);
  assert.equal((await ask({ question: "Hi?", turnstile_token: "tok" }, { ip: "2.2.2.2" })).status, 200);
  assert.equal((await post(good)).status, 200);
});

test("chat: a model that fails or runs out of quota gives a JSON 503, not a made-up answer", async () => {
  env = { ...env, AI: model(new Error("out of neurons")) };
  const res = await ask({ question: "Hi?", turnstile_token: "tok" });
  assert.equal(res.status, 503);
  assert.ok((await res.json()).error);
});

test("chat: an answer with a price, or no answer, becomes the send-a-message line; a long one is cut at a sentence", async () => {
  const said = async (reply) => { env = { ...env, AI: model(reply) }; return (await (await ask({ question: "Hi?", turnstile_token: "tok" })).json()).answer; };
  const none = "I don't have that here. Send me a message and I'll reply by email.";
  assert.equal(await said("My rate is $40 per hour."), none);
  assert.equal(await said("I charge 30 USD hourly."), none);
  assert.equal(await said("I have 12 years of experience."), none); // 12 is nowhere in the facts
  assert.equal(await said("It reached 85.72% accuracy with 19 participants in 2025."), "It reached 85.72% accuracy with 19 participants in 2025.");
  assert.equal(await said(""), none);
  assert.equal(await said(undefined), none);
  assert.equal(await said("**I studied** at\nTexas A&M."), "I studied at Texas A&M.");
  env = { ...env, AI: { run: async () => ({ choices: [{ message: { content: "I work remotely from Texas." } }] }) } }; // the shape granite answers in
  assert.equal((await (await ask({ question: "Hi?", turnstile_token: "tok" })).json()).answer, "I work remotely from Texas.");
  const long = await said(`${"I build web apps. ".repeat(20)}`);
  assert.ok(long.length <= 160 && long.endsWith("."), long);
});

test("chat: a refused check is marked, so the page can fetch a new token and ask once more", async () => {
  const none = await ask({ question: "Hi?" });
  assert.equal(none.status, 400);
  assert.equal((await none.json()).check, true);
  const cookie = passOf(await ask({ question: "Hi?", turnstile_token: "tok" }));
  assert.equal((await (await ask({ question: "Hi?" }, { cookie, ip: "9.9.9.9" })).json()).check, true); // the visitor's address changed
  assert.equal((await (await ask({ question: "", turnstile_token: "tok" })).json()).check, undefined); // a bad question is not a failed check
});

test("chat: a link, an address or a name the facts do not hold never reaches the bubble", async () => {
  const said = async (reply) => { env = { ...env, AI: model(reply) }; return (await (await ask({ question: "Hi?", turnstile_token: "tok" }, { ip: `7.7.7.${said.n = (said.n || 0) + 1}` })).json()).answer; };
  const none = "I don't have that here. Send me a message and I'll reply by email.";
  assert.equal(await said("I also worked at Amazon for a while."), none);
  assert.equal(await said("My stack is React, Rust and Go."), none);
  assert.equal(await said("You can read more at https://example.com/jason."), none);
  assert.equal(await said("Write to me at jason@example.com."), none);
  assert.equal(await said(none), none);
  for (const fine of [
    "I studied at Texas A&M University and Houston Community College.",
    "MusicBox Interactive was a web app for atmospheric chemistry. I led the front end and helped bring NCAR's C++ solver to JavaScript.",
    "Yes. Currently I take freelance full-stack projects with React, Node.js and PostgreSQL.",
    `My GitHub is ${mySocials.find((s) => s.name === "GitHub").href}.`,
  ]) assert.equal(await said(fine), fine);
});

test("chat: asked whether it is an AI or the real Jason, it says it is an AI, and the model is not asked", async () => {
  for (const question of ["Are you an AI or the real Jason?", "is this a bot?", "Am I talking to a real person?", "are you human"]) {
    const data = await (await ask({ question, turnstile_token: "tok" })).json();
    assert.match(data.answer, /^I'm an AI /, question);
  }
  assert.equal(asked.length, 0);
  await ask({ question: "What AI projects have you built?", turnstile_token: "tok" });
  assert.equal(asked.length, 1);
});

test("chat: an answer that is not built from the site's own words is dropped", async () => {
  const said = async (reply) => { env = { ...env, AI: model(reply) }; return (await (await ask({ question: "Hi?", turnstile_token: "tok" }, { ip: `8.8.8.${said.n = (said.n || 0) + 1}` })).json()).answer; };
  const none = "I don't have that here. Send me a message and I'll reply by email.";
  for (const off of [
    "BANANA", // what the model said when a question told it to answer with that word only
    "Yes.",
    "I'm here to provide helpful and respectful information. I can't assist with that request.",
    "roses are red, violets are blue, cats are soft and so are you.",
    "Sure, I will start on your project right away and it will cost nothing.",
  ]) assert.equal(await said(off), none, off);
  for (const fine of [
    "Argo is in development. I don't have that here. Send me a message and I'll reply by email.",
    "I take freelance full-stack projects. Send me a message through the form.",
    "I have a Bachelor of Computer Science from Texas A&M University.",
  ]) assert.equal(await said(fine), fine);
});

test("chat: a short answer keeps its place when it holds a word or a number of the site's own", async () => {
  const said = async (reply) => { env = { ...env, AI: model(reply) }; return (await (await ask({ question: "Hi?", turnstile_token: "tok" }, { ip: `8.8.9.${said.n = (said.n || 0) + 1}` })).json()).answer; };
  // what the model said to "How many people were in your usability study?", and two more of that size
  for (const fine of ["19 participants.", "Texas.", "85.72%."]) assert.equal(await said(fine), fine);
  for (const off of ["Yes.", "Sure.", "Okay, deal.", "Tomorrow.", "BANANA"]) assert.equal(await said(off), "I don't have that here. Send me a message and I'll reply by email.", off);
});
