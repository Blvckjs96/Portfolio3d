// The page's side of one question: when it waits for the Turnstile token, when it asks again, what he says when it fails.
import test from "node:test";
import assert from "node:assert/strict";
import { askHim, DOWN, NO_CHECK } from "../src/lib/ask.js";

// a fake page: tokens the widget hands out in order ("" = none came), and the server's replies in order
const page = (tokens, replies) => {
  const p = { posts: [], renewed: 0, pass: { until: 0 }, clock: 1000 };
  p.deps = {
    post: async (question, token) => { p.posts.push(token); const r = replies.shift(); if (r instanceof Error) throw r; return r; },
    token: async () => tokens.shift() ?? "",
    renew: () => { p.renewed++; },
    pass: p.pass,
    now: () => p.clock,
  };
  return p;
};
const answer = (extra = {}) => ({ ok: true, data: { answer: "I work remotely from Texas.", ...extra } });
const refused = { ok: false, data: { error: "The check didn't pass. Reload the page and ask again.", check: true } };

test("ask: the first question waits for the token; the pass it earns covers the next one", async () => {
  const p = page(["tok1"], [answer({ verified: true }), answer()]);
  assert.deepEqual(await askHim("Hi?", p.deps), { line: "I work remotely from Texas.", ok: true });
  assert.equal(p.renewed, 1); // the token is spent: the form gets a new one
  assert.deepEqual(await askHim("Hi?", p.deps), { line: "I work remotely from Texas.", ok: true });
  assert.deepEqual(p.posts, ["tok1", ""]);
  p.clock += 31 * 60 * 1000; // the pass has run out: a token again
  p.deps.token = async () => "tok2";
  p.deps.post = async (q, t) => { p.posts.push(t); return answer({ verified: true }); };
  await askHim("Hi?", p.deps);
  assert.deepEqual(p.posts, ["tok1", "", "tok2"]);
});

test("ask: when the check never passes he says so and nothing is sent", async () => {
  const p = page([""], []);
  assert.deepEqual(await askHim("Hi?", p.deps), { line: NO_CHECK });
  assert.equal(p.posts.length, 0);
});

test("ask: a pass the server no longer takes is replaced by a new token, once", async () => {
  const p = page(["tok2"], [refused, answer({ verified: true })]);
  p.pass.until = 5000; // the page still believes in its pass
  assert.deepEqual(await askHim("Hi?", p.deps), { line: "I work remotely from Texas.", ok: true });
  assert.deepEqual(p.posts, ["", "tok2"]);
});

test("ask: a stale token is thrown away before the second try, and a second refusal ends it", async () => {
  const p = page(["old", "new"], [refused, refused]);
  assert.deepEqual(await askHim("Hi?", p.deps), { line: refused.data.error });
  assert.deepEqual(p.posts, ["old", "new"]);
  assert.equal(p.renewed, 1);
  const q = page(["old", ""], [refused]);
  assert.deepEqual(await askHim("Hi?", q.deps), { line: NO_CHECK });
});

test("ask: a dead network, a timeout or a server error gives a line of his, never a raw error", async () => {
  assert.deepEqual(await askHim("Hi?", page(["tok"], [new Error("signal timed out")]).deps), { line: DOWN });
  assert.deepEqual(await askHim("Hi?", page(["tok"], [{ ok: false, data: {} }]).deps), { line: DOWN });
  assert.deepEqual(await askHim("Hi?", page(["tok"], [{ ok: false, data: { error: "That's a lot of questions." } }]).deps), { line: "That's a lot of questions." });
});
