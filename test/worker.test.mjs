// Runs the Worker against a real local D1 (miniflare via wrangler's getPlatformProxy). No network, no real email.
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getPlatformProxy } from "wrangler";
import worker from "../worker/index.js";

const MIGRATIONS = ["0001_leads.sql", "0002_rate_hits.sql"];
let proxy, dir, env;
let realFetch, outbound;

before(async () => {
  dir = mkdtempSync(join(tmpdir(), "d1-"));
  proxy = await getPlatformProxy({ configPath: "wrangler.jsonc", persist: { path: dir } });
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
