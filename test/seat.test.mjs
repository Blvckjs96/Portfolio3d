import assert from "node:assert/strict";
import { test } from "node:test";
import { seat } from "../src/scene/shared.js";

test("each of the first projects has a place of its own, the rest stand behind from the last place back", () => {
  assert.deepEqual([0, 3, 5].map((i) => seat(i, 6)), [[0, 0], [3, 0], [5, 0]]);
  assert.deepEqual([6, 7, 11, 12].map((i) => seat(i, 6)), [[5, 1], [4, 1], [0, 1], [5, 2]]);
  for (const n of [4, 6]) for (const count of [1, 4, 9, 20]) {
    const all = Array.from({ length: count }, (_, i) => seat(i, n));
    assert.equal(new Set(all.map(String)).size, count); // no two in the same spot
    for (const [place, back] of all) { assert.ok(place >= 0 && place < n); if (back) assert.ok(all.some(([p, b]) => p === place && b === back - 1)); } // nobody stands behind an empty spot
  }
});
