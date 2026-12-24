import assert from "node:assert/strict";
import { test } from "node:test";
import { lowerLip, sayOpen, talkDelta } from "../src/scene/mouth.js";

test("talking drops the jaw from corner to corner, lifts the upper lip a little, and moves nothing else", () => {
  assert.ok(talkDelta(0, 0.795, 0.105, 1)[1] < -0.01, "lower lip drops");
  assert.ok(talkDelta(0, 0.76, 0.097, 1)[1] < -0.01, "chin drops with it");
  assert.ok(talkDelta(0.025, 0.8, 0.09, 1)[1] < -0.003, "it is still open near the corners");
  assert.ok(talkDelta(0, 0.804, 0.107, 0)[1] > 0.0005, "upper lip lifts");
  assert.ok(Math.abs(talkDelta(0.034, 0.8043, 0.086, 1)[1]) < 0.0005, "the corners stay shut");
  assert.ok(talkDelta(0, 0.8004, 0.102, 1, 1)[2] < talkDelta(0, 0.8004, 0.102, 1, 0)[2], "the parting rows turn inward");
  assert.ok(talkDelta(0.06, 0.77, 0.06, 1)[1] < talkDelta(0.075, 0.77, 0.03, 1)[1] && talkDelta(0.075, 0.77, 0.03, 1)[1] < 0, "the side of the jaw drops less the further back it sits");
  for (const far of [[0, 0.89, 0.095], [0, 0.84, 0.127], [0, 0.8, -0.1], [0.27, 0.28, -0.05], [0, 0.68, 0.06]]) for (const low of [0, 1]) assert.deepEqual(talkDelta(...far, low), [0, 0, 0]);
});

test("a point belongs to the lower lip by the way the surface faces at the crease, and by its height away from it", () => {
  assert.equal(lowerLip(0, 0.8013, -0.53), 0, "underside of the upper lip");
  assert.equal(lowerLip(0, 0.8004, 0.09), 1, "top of the lower lip");
  assert.equal(lowerLip(0.032, 0.8038, 0.01), 1, "the crease is higher at the corners");
  assert.equal(lowerLip(0, 0.7925, -0.46), 1, "under the lower lip, facing down");
  assert.equal(lowerLip(0, 0.81, 0.3), 0);
});

test("the mouth follows the letters of a line", () => {
  assert.equal(sayOpen("It's a deal.", 0), 1);
  assert.equal(sayOpen("It's a deal.", 0.07), 0.4);
  assert.equal(sayOpen("It's a deal.", 0.27), 0);
  assert.equal(sayOpen("It's a deal.", 5), 0);
});
