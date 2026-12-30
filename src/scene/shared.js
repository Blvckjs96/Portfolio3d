import { useEffect, useMemo } from "react";
import * as THREE from "three";

// Teal = AI / system. Amber = the human approval moment, nothing else.
export const TEAL = "#33c2cc";
export const AMBER = "#f5a524";
export const BG = "#05090c";

// Colours above 1.0 stay HDR through the composer, so only these pass the bloom threshold.
export const glow = (hex, k = 2.6) => new THREE.Color(hex).multiplyScalar(k);
export const TEAL_GLOW = glow(TEAL);
export const AMBER_GLOW = glow("#ff9a24", 3.4);

// One rotunda, one set of coordinates: the core stands at the origin, the floor is y = 0, he is 7.9 units tall.
// Every chapter is a fifth of the ring around the core. Its things stay where they are for good; only he and the camera travel.
// Inside a chapter x runs to the right of the screen and z toward the lens.
export const UNIT = 4.25; // units in one of his metres
export const CHAPTERS = ["home", "about", "projects", "experience", "contact"];
export const STEP = (Math.PI * 2) / CHAPTERS.length;
export const AZ = CHAPTERS.map((_, i) => i * STEP);
export const STAND = {
  desktop: [
    { jason: [-4.7, 12], cam: [0, 6.2, 29], look: [-6.2, 5.0, 12] },
    { jason: [-2.8, 12], cam: [0, 6.2, 28.5], look: [-3.0, 5.4, 12] },
    { jason: [-3.2, 12], cam: [0, 6.9, 29.5], look: [-2.1, 5.2, 12] },
    { jason: [-5.8, 12], cam: [0, 6.4, 28.5], look: [-2.6, 5.0, 12] },
    { jason: [-3.7, 12], cam: [0, 6.3, 28.5], look: [-1.1, 4.8, 12] },
  ],
  mobile: [
    { jason: [-4.7, 12], cam: [-3.2, 6.4, 26], look: [-3.2, 5.2, 12] },
    { jason: [-2.8, 12], cam: [-1.4, 6.4, 27.4], look: [-1.4, 4.6, 12] },
    { jason: [-3.2, 12], cam: [-3.2, 7.2, 28.6], look: [-3.2, 6.6, 12] },
    { jason: [-5.0, 12], cam: [-4.6, 6.8, 27.6], look: [-4.6, 5.2, 12] },
    { jason: [-3.7, 12], cam: [-2.7, 6.6, 27.6], look: [-2.7, 5.4, 12] },
  ],
};
// Experience on a phone, from the top down: heading, the years, all of him, the open box, the buttons. A wider lens, shifted, makes the room:
// no camera could step back that far in here. top and bottom are where the heading ends and the buttons begin (pixels).
export const phone = { zoom: 1, shift: 0, aside: 0, place: () => 1 };
// Home on a phone fills whatever the text card leaves free: the room under it, or on a phone held sideways the room beside it.
// card: its right edge, the page's right edge, its top and its bottom (pixels). Returns how far back the camera stands, the height it looks at,
// and how far right of the middle the scene sits (pixels). The frame ends a little under the floor, so his shoes show, also when he steps toward the lens.
export function frameHero([right, edge, top, bottom], vw, vh) {
  const beside = edge - right > vh - bottom, free = Math.max(0.3, 1 - (beside ? top : bottom) / vh);
  const D = Math.min(19, Math.max(10.2 / free, 6.6 / ((beside ? edge - right : vw) / vh)) / 1.041);
  return { D, y: 0.5206 * D - 0.75, aside: beside ? (right + edge - vw) / 2 : 0 };
}
export const BOX = { w: 4.5, h: 3.6 };
// Held sideways there is no room under him. side is where the words at the left end (pixels): he stands beside them, as tall as the screen allows,
// and the open box lands beside him. A narrow screen keeps the box readable and makes him smaller.
export function framePhone({ cam, look, jason }, fov, vw, vh, top, bottom, side = 0) {
  const p = Math.atan2(cam[1] - look[1], cam[2] - look[2]), away = cam[2] - jason[1], room = vw - 12 - side;
  const wide = side ? Math.min(400, (bottom - top) * (BOX.w / BOX.h), Math.max(260, room - 0.36 * (bottom - top - 16))) : Math.min(vw - 32, Math.max(340, Math.min(400, (bottom - top) * 0.68)));
  const row = side ? 0 : Math.max(0, Math.min(66, (bottom - top - 480) * 2)), feet = bottom - (side ? 0 : (wide * BOX.h) / BOX.w) - 10;
  const at = (y) => Math.tan(Math.atan2(y - cam[1], away) + p), head = side ? Math.max(top + 6, feet - Math.max(120, (room - wide) / 0.36)) : top + row + 6;
  const F = (feet - head) / (at(7.7) - at(-0.2)), mid = head + F * at(7.7);
  // the pixel the lens points at: the middle of the screen, or sideways the one that puts him in the middle of the room the box leaves
  const axis = side ? side + (room - wide) / 2 - ((jason[0] - cam[0]) * F) / away : vw / 2;
  const put = (out, x, y, d) => { const u = (-(y - mid) / F) * d; return out.set(cam[0] + ((x - axis) / F) * d, cam[1] + u * Math.cos(p) - d * Math.sin(p), cam[2] - u * Math.sin(p) - d * Math.cos(p)); };
  const deep = (y) => { const k = ((y - mid) / F) * Math.cos(p) + Math.sin(p); return k > 0.01 ? (cam[1] - 0.2) / k : 99; }; // as far off as it can be without sinking into the floor
  phone.zoom = (F * 2 * Math.tan((fov * Math.PI) / 360)) / vh; phone.shift = mid - vh / 2; phone.aside = axis - vw / 2;
  // Where box i is when it is u of the way forward; returns its scale. It goes round him, never across: out to the edge on its side, down along it,
  // and it only grows once its top is below his feet. While any of it is above them it is further off than he is.
  // seats: the middle of the row the boxes wait in. lane and land: the middle and the top of the place the open one comes to
  const tall = BOX.h / BOX.w, tiny = wide / 4 - 6, seats = side ? side + room / 2 : vw / 2, lane = side ? vw - 12 - wide / 2 : vw / 2, land = side ? bottom - wide * tall : feet + 10;
  phone.place = (out, i, way, u) => {
    const w = tiny + (wide - tiny) * smooth(clamp01((u - 0.55) / 0.45)), high = top + 34 - tiny * tall / 2, y = high + (land - high) * smooth(clamp01(u / 0.6)) + (w * tall) / 2;
    const seat = seats + (i - 1.5) * (wide / 4), x = seat + (lane + (way * (wide - w)) / 2 - seat) * smooth(clamp01(u / 0.35)), d = Math.min(34 - 6 * Math.sin(Math.PI * u), deep(y + (w * tall) / 2));
    put(out, x, y, d); return (w * d) / (F * BOX.w);
  };
  return { wide, head, feet }; // pixels: the open box's width, the rows of the top of his head and of the floor
}
export const CORE = new THREE.Vector3(0, 4.7, 0);

// Shared mutable state, written by the camera rig and the gestures, read inside useFrame loops.
export const sceneState = {
  t: 0, v: 0, here: 0, going: false, // where he is on the ring (0 … 5, chapter by chapter), how fast, the nearest chapter, on his way or not
  dir: 0, facing: 1, // which way along the ring he is sent, and how far he has turned that way (0 … 1)
  hold: 0, az: 0, approve: -1, focus: null, point: null, flash: 0,
  px: 0, py: 0, // where the visitor leans: mouse on desktop, tilt or a slow drift on phones; always damped
  energy: 0, // how hard the core is working
  jason: new THREE.Vector3(-4.7, 0, 12), handR: new THREE.Vector3(), handL: new THREE.Vector3(), // world
};
// the ring is closed: from the last chapter to the first is one step as well
// The spring his hips ride on, 18 a second and critically damped, moved on by one frame: returns where it is and how fast.
// It is taken in steps of 17 ms at most. With two steps to every frame it ran away once frames took 92 ms, and he sank through the floor
export const ride = (x, v, want, dt) => {
  const n = Math.max(2, Math.ceil(dt / 0.017)), h = dt / n;
  for (let i = 0; i < n; i++) { v += (324 * (want - x) - 36 * v) * h; x += v * h; }
  return [x, v];
};
export const lap = (n) => ((n % CHAPTERS.length) + CHAPTERS.length) % CHAPTERS.length;
export const awayFrom = (i) => { const d = Math.abs(sceneState.t - i); return Math.min(d, CHAPTERS.length - d); };
export const weight = (i) => smooth(clamp01(1 - awayFrom(i) * 1.7));
// screens idle when nobody stands in front of them: they dim, they never move or shrink
export const power = (i) => 0.22 + 0.78 * weight(i);
// what the hall looks like from the core, filmed once (Probe in World); every polished thing reflects it
export const hallCube = { value: null };

// What a slow device gives up, one step at a time, the least visible first. 4: everything.
// 3: the page's glass is plain CSS blur (the lens repaints the page behind every pane on each frame: half a frame's script time), and the scene's glass bends a smaller picture.
// 2: one canvas pixel for each CSS pixel. 1: no antialiasing, no floor mirror. 0: three quarters of the pixels each way.
export const TOP = 4;
export const quality = (tier) => ({ lean: tier < TOP, dpr: tier > 2 ? [1, 1.5] : tier > 0 ? 1 : 0.75, samples: tier > 1 ? 4 : 0, mirror: tier > 1 });
// Far below a smooth picture it gives up two steps at once. A step that buys less than a tenth more frames points at a limit set elsewhere
// (a phone saving its battery draws 30 a second whatever the scene costs): after two of those in a row it keeps what is left.
export const START = { tier: TOP, fps: 0, idle: 0 };
export const drop = ({ tier, fps: before, idle }, fps) => {
  idle = before && fps < before * 1.1 ? idle + 1 : 0;
  return { tier: idle > 1 ? tier : Math.max(0, tier - (fps < 30 ? 2 : 1)), fps, idle };
};

// The scene's shaders, built before its first frame without making the page stand still (Warm in World.jsx says why).
// One short task at a time: ask for them all, wait until the browser has built them off the main thread, then read what each one takes in. Returns what stops it.
export const warmUp = ({ build, programs, done, now = () => performance.now(), later = setTimeout, cancel = clearTimeout }) => {
  let t0 = null, built = false, i = 0, id;
  const step = () => {
    const t = now(), list = programs(), again = (ms) => { id = later(step, ms); };
    if (t0 === null) { t0 = t; build(); return again(16); }
    // After 5 s it goes on anyway: a driver that never reports "done" must not leave the hall empty.
    if (!built && !(built = t - t0 > 5000 || list.every((p) => p.isReady()))) return again(16);
    // Reading what a finished shader takes in is hundreds of calls for each one: a short task of them at a time, not all of them inside the first frame.
    // The clock is read after the work, so every task finishes at least one shader however slow the device is.
    while (i < list.length) { list[i].getUniforms(); list[i++].getAttributes(); if (now() - t > 24) return again(0); }
    done();
  };
  id = later(step, 0);
  return () => cancel(id);
};

// The core gathers light and projects one of n boxes after another; a choice (only) is projected at once. Seconds into the round:
const ROUND = 4.6;
export function traffic(time, n, only = -1) {
  const round = Math.floor(time / ROUND), chosen = only >= 0, s = chosen ? time + 0.8 : time - round * ROUND, end = 1 - smooth(clamp01((s - (chosen ? 1.5 : 3.5)) / 0.9));
  return { target: chosen ? only : (round * 3 + 1) % n, energy: 0.12 + 0.88 * smooth(clamp01(s / 0.8)) * (1 - smooth(clamp01((s - 1.2) / 1.6))), on: smooth(clamp01((s - 0.75) / 0.2)) * end, head: (s - 0.8) / 0.55, lit: smooth(clamp01((s - 1.3) / 0.3)) * end };
}
// one box's beam, driven by the traffic above
export function feed(u, flow, i, chapter) {
  const mine = flow.target === i; u.show.value = weight(chapter); u.on.value = mine ? flow.on : 0; u.head.value = mine ? flow.head : 2;
}

// Projects on a desktop window too narrow for the name buttons and the screens side by side. Framed at 1440x900 the screens reach 465 px
// to the left of the middle and 682 px to the right, 712 once the camera has stepped back for a narrow window. Says how much smaller the scene must get and how far right it must move, in px,
// for the first screen to clear the names (their right edge, in px) and the last one to stay on the page
export function fitScreens(vw, vh, names) {
  const k = Math.min(vw / 1440, vh / 900), left = names + 22, s = Math.min(1, (vw - 12 - left) / (1177 * k));
  return vw / 2 - 465 * k >= left ? { s: 1, right: 0 } : { s, right: left - vw / 2 + 465 * k * s };
}

// the place a project's screen takes, and how far back it stands there: the first n get a place each, the rest stand behind, filling from the last place back
export const seat = (i, n) => (i < n ? [i, 0] : [n - 1 - ((i - n) % n), 1 + Math.floor((i - n) / n)]);

export const glide = (x) => x * x * x * (x * (x * 6 - 15) + 10); // starts and ends at rest, without a jolt
export const smooth = (x) => x * x * (3 - 2 * x);
export const clamp01 = (x) => Math.min(1, Math.max(0, x));

// 2D canvas texture, painted once now and once more when the web fonts have arrived.
export function useCanvasTexture(w, h, paint) {
  const tex = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return t;
  }, [w, h]);
  useEffect(() => {
    let live = true;
    const draw = () => {
      if (!live) return;
      const g = tex.image.getContext("2d");
      g.clearRect(0, 0, w, h); paint(g, w, h); tex.needsUpdate = true;
    };
    draw();
    if (document.fonts) Promise.all(['600 40px "Space Grotesk"', '500 40px "Inter"', '500 40px "JetBrains Mono"'].map((f) => document.fonts.load(f))).then(draw, () => {});
    return () => { live = false; };
  }, [tex, w, h, paint]);
  return tex;
}
export const DISPLAY = '"Space Grotesk", system-ui, sans-serif';
export const TEXT = '"Inter", system-ui, sans-serif';
export const MONO = '"JetBrains Mono", ui-monospace, Menlo, monospace';
// Shade under the words on a 3D pane: beams cross behind the pane, never through the text.
// The soft edge is a shadow cast by a shape off the canvas: Safari has no filter on a 2D canvas.
export function shade(g, w, h, a = 0.55, rgb = "3,14,18") {
  g.save(); g.shadowColor = `rgba(${rgb},${a})`; g.shadowBlur = 52; g.shadowOffsetX = w * 2; g.fillStyle = "#000"; g.beginPath(); g.roundRect(34 - w * 2, 34, w - 68, h - 68, 60); g.fill(); g.restore();
}
export function wrapText(g, text, x, y, width, line, max = 9) {
  let row = "", n = 0;
  for (const word of text.split(" ")) {
    if (row && g.measureText(row + " " + word).width > width) { g.fillText(row, x, y + n++ * line); row = word; if (n >= max) return n; } else row = row ? row + " " + word : word;
  }
  g.fillText(row, x, y + n++ * line);
  return n;
}

// Studio light for glass and chrome: soft bands only, so nothing recognisable is ever reflected.
let studioTex;
export function studio() {
  if (studioTex) return studioTex;
  const c = document.createElement("canvas");
  c.width = 512; c.height = 256;
  const g = c.getContext("2d"), sky = g.createLinearGradient(0, 0, 0, 256);
  [[0, "#f4feff"], [0.2, "#a9eef2"], [0.4, "#1f7f89"], [0.52, "#0a1c22"], [0.7, "#2b2560"], [1, "#0b1a20"]].forEach(([o, col]) => sky.addColorStop(o, col));
  g.fillStyle = sky; g.fillRect(0, 0, 512, 256);
  [[120, 70, 110, "rgba(255,255,255,0.75)"], [390, 150, 120, "rgba(139,124,255,0.5)"], [250, 190, 110, "rgba(51,194,204,0.45)"]].forEach(([x, y, r, col]) => {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, col); gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 512, 256);
  });
  studioTex = new THREE.CanvasTexture(c);
  studioTex.mapping = THREE.EquirectangularReflectionMapping; studioTex.colorSpace = THREE.SRGBColorSpace;
  return studioTex;
}

export const faceUniforms = (w, h) => ({ hover: { value: 0 }, sweep: { value: 0 }, flash: { value: 0 }, show: { value: 1 }, back: { value: 0 }, core: { value: CORE }, size: { value: new THREE.Vector2(w, h) } });

// the page sits above the canvas: a press on a link or button must not also reach the glass behind it
export const onGlass = (e) => !e.nativeEvent.target.closest?.("a,button,input,textarea,label,dialog");

// fine wear: a few long scratches and finger-soft smudges, used as roughness on everything made of steel
let wearTex;
export function wear() {
  if (wearTex) return wearTex;
  const c = document.createElement("canvas"); c.width = c.height = 512;
  const g = c.getContext("2d"); let s = 9; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  g.fillStyle = "rgb(0,92,0)"; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 70; i++) { const x = r() * 512, y = r() * 512, R = 20 + r() * 80, d = g.createRadialGradient(x, y, 0, x, y, R); d.addColorStop(0, `rgba(0,${r() > 0.5 ? 170 : 40},0,.28)`); d.addColorStop(1, "rgba(0,90,0,0)"); g.fillStyle = d; g.fillRect(0, 0, 512, 512); }
  for (let i = 0; i < 260; i++) { g.strokeStyle = `rgba(0,${150 + r() * 105},0,${0.1 + r() * 0.4})`; g.lineWidth = 0.4 + r() * 0.7; const x = r() * 512, y = r() * 512, a = (r() - 0.5) * 0.5, l = 10 + r() * 90; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  wearTex = new THREE.CanvasTexture(c); wearTex.wrapS = wearTex.wrapT = THREE.RepeatWrapping; wearTex.anisotropy = 4;
  return wearTex;
}
