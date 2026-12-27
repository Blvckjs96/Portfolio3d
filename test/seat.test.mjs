import assert from "node:assert/strict";
import { test } from "node:test";
import { fitScreens, seat } from "../src/scene/shared.js";

test("each of the first projects has a place of its own, the rest stand behind from the last place back", () => {
  assert.deepEqual([0, 3, 5].map((i) => seat(i, 6)), [[0, 0], [3, 0], [5, 0]]);
  assert.deepEqual([6, 7, 11, 12].map((i) => seat(i, 6)), [[5, 1], [4, 1], [0, 1], [5, 2]]);
  for (const n of [4, 6]) for (const count of [1, 4, 9, 20]) {
    const all = Array.from({ length: count }, (_, i) => seat(i, n));
    assert.equal(new Set(all.map(String)).size, count); // no two in the same spot
    for (const [place, back] of all) { assert.ok(place >= 0 && place < n); if (back) assert.ok(all.some(([p, b]) => p === place && b === back - 1)); } // nobody stands behind an empty spot
  }
});

test("a narrow desktop window: the first screen clears the name buttons and the last stays on the page", () => {
  for (const [vw, vh] of [[1024, 768], [1180, 820], [1280, 800], [1366, 1024], [1024, 1366], [1280, 1024]]) {
    const { s, right } = fitScreens(vw, vh, 232), k = Math.min(vw / 1440, vh / 900);
    assert.ok(s > 0.8 && s <= 1, `${vw}x${vh} shrinks to ${s}`);
    assert.ok(vw / 2 + right - 465 * k * s >= 232 + 16 - 0.01, `${vw}x${vh} first screen`);
    assert.ok(vw / 2 + right + 712 * k * s <= vw - 12 + 0.01, `${vw}x${vh} last screen`);
  }
  for (const [vw, vh] of [[1440, 900], [1920, 1080], [1280, 720], [2560, 1440]]) assert.deepEqual(fitScreens(vw, vh, 232), { s: 1, right: 0 }); // wide enough: nothing moves
});
