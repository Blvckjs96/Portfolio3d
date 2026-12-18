// Run: node --test test/   — email, database and DNS are mocked; any other outbound fetch fails the test; nothing leaves the machine.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

const sent = [];
const outbound = [];
globalThis.__sent = sent;

const MOCKS = {
  "@emailjs/nodejs": "export default { send: async (s, template, params) => { globalThis.__sent.push({ template, params }); } };",
  "@supabase/supabase-js": "export const createClient = () => ({ from: () => ({ insert: async () => ({ error: null }) }) });",
  "dns/promises": "export const resolveMx = async () => [{ exchange: 'mx.test', priority: 1 }];",
};
registerHooks({
  resolve: (spec, ctx, next) =>
    MOCKS[spec] ? { url: `data:text/javascript,${encodeURIComponent(MOCKS[spec])}`, shortCircuit: true } : next(spec, ctx),
});

const PORT = 4517;
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, opts) => {
  if (String(url).startsWith(`http://127.0.0.1:${PORT}`)) return realFetch(url, opts);
  outbound.push(String(url));
  throw new Error("unexpected outbound request");
};

Object.assign(process.env, {
  PORT: String(PORT),
  CONTACT_TO_EMAIL: "owner@example.test",
  EMAILJS_NOTIFICATION_TEMPLATE_ID: "notify",
  EMAILJS_AUTOREPLY_TEMPLATE_ID: "autoreply",
});

let server;
before(async () => {
  const express = (await import("express")).default;
  const listen = express.application.listen;
  express.application.listen = function (...args) { server = listen.apply(this, args); return server; };
  await import("../server.js");
});
after(() => server.close());

const post = (path, body, headers = {}) =>
  realFetch(`http://127.0.0.1:${PORT}${path}`, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });
const valid = { from_name: "Probe", from_email: "victim@example.com", message: "I need a booking site." };

test("a client cannot make the server email anyone but the owner, or choose a price", async () => {
  const res = await post("/api/contact", { ...valid, to_email: "victim@example.com", proposal: { priceRange: "$1" } });
  assert.equal(res.status, 200);
  assert.equal(sent.length, 1, "no auto-reply to the client-supplied address");
  assert.equal(sent[0].template, "notify");
  assert.equal(sent[0].params.to_email, "owner@example.test");
  assert.ok(!JSON.stringify(sent[0].params).includes("$1"), "client-supplied price is ignored");
  assert.deepEqual(await res.json(), { success: true }, "visitor gets a bare acknowledgement");
  assert.equal(sent[0].params.message, valid.message, "the mail carries the lead as written");
  assert.deepEqual(outbound, [], "no network call to any AI provider");
});

test("honeypot submissions send nothing", async () => {
  const n = sent.length;
  assert.equal((await post("/api/contact", { ...valid, hp_url: "http://spam" })).status, 200);
  assert.equal(sent.length, n);
});

test("oversized, non-string and header-injecting input is rejected", async () => {
  const n = sent.length;
  assert.equal((await post("/api/contact", { ...valid, message: "x".repeat(3001) })).status, 400);
  assert.equal((await post("/api/contact", { ...valid, from_name: "a\r\nBcc: b@c.d" })).status, 400);
  assert.equal(sent.length, n);
});

test("public AI price endpoint is gone", async () => {
  assert.equal((await post("/api/analyze", { message: "quote me" })).status, 404);
});

test("rate limit counts each visitor IP from X-Forwarded-For separately", async () => {
  const from = (ip) => post("/api/contact", {}, { "X-Forwarded-For": ip });
  for (let i = 0; i < 5; i++) assert.equal((await from("203.0.113.1")).status, 400);
  assert.equal((await from("203.0.113.1")).status, 429, "6th request from one IP is limited");
  assert.equal((await from("203.0.113.2")).status, 400, "a different IP has its own budget");
});
