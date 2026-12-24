import assert from "node:assert/strict";
import { test } from "node:test";
import { sayOpen, talkDelta } from "../src/scene/mouth.js";

test("talking moves the lower lip and chin down, the upper lip up, and nothing else", () => {
  assert.ok(talkDelta(0, 0.795, 0.105)[1] < -0.008, "lower lip drops");
  assert.ok(talkDelta(0, 0.76, 0.097)[1] < -0.008, "chin drops with it");
  assert.ok(talkDelta(0, 0.804, 0.107)[1] > 0.0005, "upper lip lifts");
  assert.equal(talkDelta(0.03, 0.799, 0.088)[1] > -0.001, true, "the corners stay shut");
  assert.ok(talkDelta(0, 0.8008, 0.103)[3] > 0.8 && talkDelta(0, 0.795, 0.105)[3] < 0.01, "only the crease is dark");
  for (const far of [[0, 0.89, 0.095], [0, 0.84, 0.127], [0, 0.8, -0.1], [0.27, 0.28, -0.05], [0, 0.68, 0.06]]) assert.deepEqual(talkDelta(...far), [0, 0, 0, 0]);
});

test("the mouth follows the letters of a line", () => {
  assert.equal(sayOpen("It's a deal.", 0), 1);
  assert.equal(sayOpen("It's a deal.", 0.07), 0.4);
  assert.equal(sayOpen("It's a deal.", 0.27), 0);
  assert.equal(sayOpen("It's a deal.", 5), 0);
});
