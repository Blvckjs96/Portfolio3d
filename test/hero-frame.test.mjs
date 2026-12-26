import assert from "node:assert/strict";
import { test } from "node:test";
import { frameHero } from "../src/scene/shared.js";

// A 55 degree lens: the screen is 1.041 of the camera's distance tall, and its bottom edge is 0.5206 of that distance below the point it looks at.
const check = (vw, vh, card) => {
  const f = frameHero(card, vw, vh), px = (units) => (units * vh) / (1.041 * f.D), under = px(0.5206 * f.D - f.y);
  return { ...f, floor: under, head: vh - under - px(7.9), mid: vw / 2 + f.aside }; // floor: pixels of floor above the bottom edge; head: the row of the top of his head
};

test("upright phone: he stands under the card, in the middle, and his shoes clear the bottom edge", () => {
  for (const [vw, vh, card] of [[390, 844, [370, 390, 81, 368]], [375, 667, [355, 375, 81, 368]], [440, 796, [420, 440, 79, 339]], [768, 1024, [656, 768, 81, 323]]]) {
    const f = check(vw, vh, card);
    assert.equal(f.aside, 0);
    assert.ok(f.floor >= 20, `${vw}x${vh}: ${f.floor}px of floor under him`);
    assert.ok(f.head > card[3], `${vw}x${vh}: his head at ${f.head}, the card ends at ${card[3]}`);
  }
});

test("phone held sideways: he stands beside the card, under the navigation, and his shoes clear the bottom edge", () => {
  for (const [vw, vh, card] of [[844, 390, [548, 804, 81, 323]], [667, 375, [371, 627, 81, 368]], [956, 330, [598, 894, 79, 321]]]) {
    const f = check(vw, vh, card);
    assert.ok(f.mid > card[0] && f.mid < card[1], `${vw}x${vh}: the middle of the scene at ${f.mid}`);
    assert.ok(f.floor >= 12, `${vw}x${vh}: ${f.floor}px of floor under him`);
    assert.ok(f.head > card[2], `${vw}x${vh}: his head at ${f.head}, the navigation ends at ${card[2]}`);
  }
});
