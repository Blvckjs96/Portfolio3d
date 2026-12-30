import test from "node:test";
import assert from "node:assert/strict";
import { warmUp } from "../src/scene/shared.js";

// A hand-cranked clock and task queue, and shaders that count how often they are read.
const rig = (n, { tick = 1 } = {}) => {
  const r = { time: 0, queue: [], built: 0, done: 0, ready: false };
  r.list = Array.from({ length: n }, () => ({ reads: 0, isReady: () => r.ready, getUniforms() { this.reads++; }, getAttributes() {} }));
  r.stop = warmUp({
    build: () => r.built++, programs: () => r.list, done: () => r.done++,
    now: () => (r.time += tick), later: (f) => r.queue.push(f), cancel: () => (r.queue.length = 0),
  });
  r.run = (tasks) => { for (let i = 0; i < tasks && r.queue.length; i++) r.queue.shift()(); return r; };
  return r;
};

test("warm-up: nothing is read, and no frame is allowed, before every shader is built", () => {
  const r = rig(3).run(10);
  assert.equal(r.built, 1);
  assert.deepEqual([r.done, ...r.list.map((p) => p.reads)], [0, 0, 0, 0]);
  r.ready = true; r.run(10);
  assert.deepEqual([r.done, ...r.list.map((p) => p.reads)], [1, 1, 1, 1]);
  assert.equal(r.queue.length, 0);
});

test("warm-up: on a device where one shader fills a whole task, each task still finishes one", () => {
  const r = rig(3, { tick: 100 }); r.ready = true; r.run(2);
  assert.deepEqual(r.list.map((p) => p.reads), [1, 0, 0]);
  r.run(10);
  assert.deepEqual([r.done, ...r.list.map((p) => p.reads)], [1, 1, 1, 1]);
});

test("warm-up: a driver that never reports its shaders as built starts the scene after 5 s anyway", () => {
  const r = rig(2, { tick: 1000 }).run(20);
  assert.equal(r.done, 1);
});

test("warm-up: stopped, it does nothing more", () => {
  const r = rig(2); r.run(1); r.stop(); r.ready = true; r.run(10);
  assert.deepEqual([r.done, r.list[0].reads], [0, 0]);
});
