// Run: node --test test/   — email, database, DNS and the AI are all mocked; nothing leaves the machine.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

const sent = [];
const aiCalls = [];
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
  aiCalls.push(JSON.parse(opts.body));
  return new Response(JSON.stringify({ choices: [{ message: { content: "DRAFT: a booking site." } }] }));
};

Object.assign(process.env, {
  PORT: String(PORT),
  CONTACT_TO_EMAIL: "owner@example.test",
  NVIDIA_API_KEY: "test",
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

const post = (path, body) =>
  realFetch(`http://127.0.0.1:${PORT}${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const valid = { from_name: "Probe", from_email: "victim@example.com", message: "I need a booking site." };

test("a client cannot make the server email anyone but the owner, or choose a price", async () => {
  const res = await post("/api/contact", { ...valid, to_email: "victim@example.com", proposal: { priceRange: "$1" } });
  assert.equal(res.status, 200);
  assert.equal(sent.length, 1, "no auto-reply to the client-supplied address");
  assert.equal(sent[0].template, "notify");
  assert.equal(sent[0].params.to_email, "owner@example.test");
  assert.ok(!JSON.stringify(sent[0].params).includes("$1"), "client-supplied price is ignored");
  assert.deepEqual(await res.json(), { success: true }, "visitor gets a bare acknowledgement");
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

test("public AI price endpoint is gone and the prompt makes no false claim", async () => {
  assert.equal((await post("/api/analyze", { message: "quote me" })).status, 404);
  const prompts = JSON.stringify(aiCalls);
  assert.ok(prompts.includes("since 2023"));
  assert.ok(!/10\+ years|billable rate/i.test(prompts));
});

test("rate limit kicks in", async () => {
  let status;
  for (let i = 0; i < 3; i++) status = (await post("/api/contact", {})).status;
  assert.equal(status, 429);
});
