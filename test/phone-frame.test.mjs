import assert from "node:assert/strict";
import { test } from "node:test";
import { framePhone, phone, STAND } from "../src/scene/shared.js";

// Experience on a phone. side is where the heading and the years end at the left; he is about 0.36 of his height wide.
test("phone held sideways: he stands between the years and the open box, and both fit the screen", () => {
  for (const [vw, vh, side] of [[844, 390, 374], [667, 320, 302], [956, 330, 419]]) {
    const top = 62, bottom = vh - 10, { wide, head, feet } = framePhone(STAND.mobile[3], 55, vw, vh, top, bottom, side), room = vw - 12 - side - wide;
    assert.ok(wide >= 260 && wide * 0.8 <= bottom - top + 1, `${vw}x${vh}: the box is ${wide} wide`);
    assert.ok(head >= top && feet <= bottom, `${vw}x${vh}: his head at ${head}, the floor at ${feet}`);
    assert.ok(feet - head >= 150, `${vw}x${vh}: he is ${feet - head} tall`);
    assert.ok(0.36 * (feet - head) <= room + 1, `${vw}x${vh}: he needs ${0.36 * (feet - head)} of the ${room} beside the box`);
    assert.ok(phone.aside > 0 && phone.aside < vw / 2, `${vw}x${vh}: the scene sits ${phone.aside} right of the middle`);
  }
});

test("upright phone: the lens stays in the middle of the screen", () => {
  framePhone(STAND.mobile[3], 55, 390, 844, 150, 760);
  assert.equal(phone.aside, 0);
});
