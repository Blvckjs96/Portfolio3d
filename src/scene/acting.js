// What he does, chapter by chapter. A beat is either a recorded clip (motion.bin, see tools/character/motion.py) or a pose that
// keeps moving by itself; hands, face and gaze are always ours. A pose is one flat list of numbers, so blending, damping and scrolling between
// chapters are the same three lines for an arm, a finger, a brow or a breath.
// Arms are in his own frame (x = his left, y up, z = facing), in metres from the shoulder:
// wrist, where the elbow hangs, where the hand points, where the palm faces.
// spot and turn: where he does it, in units from his place in the chapter, and how far he swings round. He walks there.

// per finger: three joints in degrees, then spread; the thumb has a twist as well. Same order for both hands.
const HAND = {
  rest: [12, 14, 8, 0, 15, 17, 9, 0, 18, 19, 10, 0, 20, 20, 10, 0, 0, 5, 5, 0, 0],
  open: [4, 6, 3, -3, 2, 5, 3, 0, 4, 7, 4, 2, 7, 10, 6, 5, -10, -2, -4, -10, 0],      // controls: open, never rigid
  loose: [18, 22, 12, 0, 22, 26, 14, 0, 27, 30, 16, 1, 32, 33, 17, 3, 2, 10, 10, -2, 0], // a held gesture between two words
  touch: [4, 8, 5, -2, 8, 14, 8, 0, 34, 44, 24, 1, 44, 50, 26, 3, 4, 18, 18, 6, 8],      // two fingers on a pane of glass
  shake: [10, 10, 6, -2, 9, 10, 6, 0, 11, 12, 7, 1, 14, 14, 8, 3, -12, -6, 2, -14, -4], // offered: flat, thumb up
  point: [0, 3, 2, 0, 70, 92, 52, 0, 74, 94, 52, 0, 76, 92, 50, 0, 3, 46, 33, 27, 23],  // one finger
  grip: [26, 30, 16, 0, 28, 32, 18, 0, 30, 34, 19, 0, 32, 36, 20, 0, 4, 16, 14, -6, 0], // round another hand
  think: [50, 66, 36, 0, 57, 71, 38, 0, 62, 73, 40, 0, 64, 73, 38, 0, 5, -4, 34, 7, 4], // loose fist
  palm: [-5, 1, 0, -2, -6, 0, 0, 0, -5, 1, 0, 2, -4, 2, 0, 4, -6, 0, -6, -8, 0],        // approves
};
// the handshake, in seconds from the moment he reaches out: the visitor's hand of light arrives, they clasp, shake twice, let go
export const SHAKE = { come: 0.55, clasp: 1.15, free: 2.75, gone: 3.4 };
const line = (x, a, b) => Math.min(1, Math.max(0, (x - a) / (b - a)));
export const grip = (at) => line(at, SHAKE.clasp - 0.18, SHAKE.clasp) * (1 - line(at, SHAKE.free, SHAKE.free + 0.2));
const FACE = ["smile", "sad", "press", "browUpL", "browUpR", "browDown", "browSad", "lid"];
export const MORPHS = FACE.slice(0, 7);
export const AT = { L: 0, R: 12, handL: 24, handR: 45, face: 66, lid: 73, lean: 74, head: 77, up: 79, breath: 80, body: 81 };
const side = { L: [[0.085, -0.462, 0.045], [0.3, -0.3, -1], [0.06, -1, 0.2], [-1, 0, -0.12]], R: [[-0.085, -0.462, 0.045], [-0.3, -0.3, -1], [-0.06, -1, 0.2], [1, 0, -0.12]] };
const pose = ({ L = side.L, R = side.R, hl = "rest", hr = "rest", face = {}, lean = [0, 0, 0], head = [0, 0], up = 0, breath = 1, live, clip, eye, shake, time = [4, 6], spot = [0, 0], turn = 0 }) =>
  ({ v: Float32Array.from([...L.flat(), ...R.flat(), ...HAND[hl], ...HAND[hr], ...FACE.map((k) => face[k] ?? 0), ...lean, ...head, up, breath, ...Array(18).fill(0)]), live, clip, eye, shake, time, spot, turn });
export const SIZE = 99;
// how fast each part answers: fingers first, then arms, then the weight of the body
export const RATE = Float32Array.from({ length: SIZE }, (_, i) => (i < 24 ? 24 : i < 66 ? 20 - ((i - 24) % 21 >> 2) * 1.2 : i < 74 ? 7 : i < 81 ? 6 : 10));

const add = (v, i, x, y, z) => { v[i] += x; v[i + 1] += y; v[i + 2] += z; };
const ease = (x) => { const u = Math.min(1, Math.max(0, x)); return u * u * u * (u * (u * 6 - 15) + 10); };
// a presenter's hands: they arrive, hold still, and come down once on the word that counts. Nothing sways.
// Between the words the fingers hang loose; on the word they open.
const hit = (at, from) => ease((at - from) / 0.2) - ease((at - from - 0.45) / 0.5);
const stress = (arms, times, k = 0.06) => (v, t, u, at) => {
  const h = times.reduce((n, x) => n + hit(at, x), 0), slack = 0.8 * (1 - Math.min(1, h));
  for (const s of arms) { add(v, AT[s], 0, -h * k, h * k * 0.5); for (let i = 0, o = AT["hand" + s]; i < 21; i++) v[o + i] += (HAND.loose[i] - v[o + i]) * slack; }
  v[AT.head] -= h * 0.035;
};
const nods = (v, at, from) => { const u = (at - from) / 0.9; if (u > 0 && u < 1) v[AT.head] -= Math.sin(u * Math.PI) * 0.13; };
const mirror = (a) => a.map(([x, y, z]) => [-x, y, z]);
const both = (L, h) => ({ L, R: mirror(L), hl: h, hr: h });
// one open hand shows something at his left; the same at his right
const SHOW = [[0.29, -0.06, 0.25], [0.45, -0.9, -0.3], [0.82, 0.34, 0.46], [-0.1, 0.66, 0.7]], HIGH = [[0.28, 0.07, 0.26], [0.45, -0.9, -0.3], [0.74, 0.5, 0.45], [-0.15, 0.4, 0.9]];
const READY = both([[-0.065, -0.30, 0.27], [0.8, -0.6, -0.35], [-0.55, 0.36, 0.7], [-0.75, -0.2, -0.5]], "open");   // fingertips together in front of him
const FRAME = both([[0.03, -0.20, 0.31], [0.75, -0.8, -0.2], [-0.05, 0.3, 1], [-1, 0.05, 0.05]], "open");              // the size of the thing, between two flat hands
const GIVE = both([[0.13, -0.21, 0.29], [0.6, -0.9, -0.2], [0.35, 0.2, 0.9], [-0.25, 0.9, -0.1]], "open");            // open palms to the visitor
export const ACTS = [
  // hero: hello, then straight to it
  [
    pose({ clip: "greet", hl: "rest", hr: "palm", face: { smile: 0.95, browUpL: 0.45, browUpR: 0.45 }, eye: 1,
      live: (v) => { for (let i = 0; i < 12; i++) v[i] = L0[i]; const k = Math.min(1, Math.max(0, (v[AT.R + 1] + 0.12) * 4)); add(v, AT.R, -0.11 * k, 0.02 * k, -0.02 * k); } }), // the wave stays beside his face, never over it
    pose({ ...GIVE, face: { smile: 0.65, browUpL: 0.3, browUpR: 0.3 }, eye: 1, time: [4.5, 5.5], live: stress(["L", "R"], [1.0, 2.3]) }),
    pose({ L: HIGH, hl: "open", face: { smile: 0.6, browUpR: 0.3 }, lean: [0, 0.07, 0], time: [4, 5], spot: [-1.5, 0.5], turn: 0.28 }),
    pose({ ...FRAME, face: { smile: 0.45, browUpL: 0.3 }, time: [4.5, 5.5], // draws two panes apart, holds them, lets go
      live: (v, t, u, at) => { const k = ease((at - 0.7) / 0.45) - ease((at - 2.9) / 0.6); add(v, AT.L, k * 0.12, k * 0.05, -k * 0.02); add(v, AT.R, -k * 0.12, k * 0.05, -k * 0.02); } }),
    pose({ ...READY, face: { smile: 0.6, browUpL: 0.2, browUpR: 0.2 }, eye: 1, time: [3, 4] }),
  ],
  // about: a moment's thought, then he says it
  [
    pose({ R: [[0.085, 0.045, 0.235], [-0.55, -1, 0.25], [0.42, 0.9, -0.12], [0.35, -0.15, -0.9]], hr: "think", face: { press: 0.3, browUpL: 0.55, browUpR: 0.15, lid: 0.05 }, head: [0.0, 0.06], time: [3.4, 4.2], turn: 0.12, live: (v, t, u, at) => nods(v, at, 2.3) }),
    pose({ L: SHOW, hl: "open", face: { smile: 0.6, browUpL: 0.3, browUpR: 0.3 }, lean: [0, 0.06, 0], time: [4, 5], turn: 0.3, live: stress(["L"], [1.3], 0.045) }),
    pose({ ...FRAME, face: { smile: 0.45, browUpL: 0.3, browUpR: 0.25 }, eye: 1, time: [4.5, 5.5], live: stress(["L", "R"], [0.9, 1.9, 3.1]) }),
    pose({ ...READY, face: { smile: 0.65, browUpL: 0.2, browUpR: 0.2 }, eye: 1, time: [3.5, 4.5] }),
  ],
  // projects: he presents the screens, one clear gesture each
  [
    pose({ L: HIGH, hl: "open", face: { smile: 0.5, browUpL: 0.35 }, lean: [0, 0.08, 0], time: [4, 5], turn: 0.28, live: stress(["L"], [1.4], 0.045) }),
    pose({ ...FRAME, face: { press: 0.25, smile: 0.25, browDown: 0.2 }, eye: 1, time: [4.5, 5.5], live: stress(["L", "R"], [0.9, 2.2, 3.2]) }),
    pose({ R: mirror(SHOW), hr: "open", face: { smile: 0.5, browUpR: 0.35 }, lean: [0, -0.07, 0], time: [4, 5], turn: -0.2, live: stress(["R"], [1.4], 0.045) }),
    pose({ ...READY, face: { smile: 0.5, browUpL: 0.2, browUpR: 0.2 }, eye: 1, time: [3.5, 4.5] }),
  ],
  // experience: beside the open box, then to the visitor, then back to the box
  [
    pose({ L: SHOW, hl: "open", face: { smile: 0.55, browUpL: 0.3, browUpR: 0.2 }, lean: [0, 0.05, 0], time: [4, 5], turn: 0.22, live: stress(["L"], [1.2, 2.6], 0.045) }),
    pose({ ...FRAME, face: { smile: 0.4, browUpL: 0.3, browUpR: 0.25 }, eye: 1, time: [4.5, 5.5], live: stress(["L", "R"], [0.8, 1.8, 3.0]) }),
    pose({ ...READY, face: { smile: 0.55, browUpL: 0.2, browUpR: 0.2 }, eye: 1, time: [3.5, 4.5] }),
  ],
  // contact: your hand and his, then the way to the form
  [
    pose({ R: [[0.07, -0.19, 0.385], [-0.5, -0.9, -0.25], [0.05, 0.02, 1], [1, 0.08, 0]], hr: "shake", face: { smile: 0.95, browUpL: 0.35, browUpR: 0.35 }, lean: [0.035, 0.08, 0], eye: 1, shake: 1, time: [4.3, 4.3], turn: 0.85,
      live: (v, t, u, at) => { const g = grip(at), b = at - SHAKE.clasp; add(v, AT.R, 0, b > 0 && b < 1.05 ? Math.sin((b / 1.05) * Math.PI * 4) * -0.032 * (1 - b * 0.35) : 0, 0); for (let i = 0; i < 21; i++) v[AT.handR + i] += (HAND.grip[i] - v[AT.handR + i]) * g; nods(v, at, SHAKE.clasp + 0.1); } }),
    pose({ L: SHOW, hl: "open", face: { smile: 0.75, browUpL: 0.3, browUpR: 0.3 }, lean: [0, 0.07, 0], time: [5, 6], turn: 0.28, live: stress(["L"], [1.3], 0.045) }),
    pose({ ...GIVE, face: { smile: 0.65, browUpL: 0.35, browUpR: 0.35 }, eye: 1, time: [4.5, 5.5], live: stress(["L", "R"], [1.0, 2.4]) }),
    pose({ ...READY, face: { smile: 0.6, browUpL: 0.2, browUpR: 0.2 }, eye: 1, time: [4, 5] }),
  ],
];
const L0 = side.L.flat();
// choosing another year: two fingers on the glass, drawn across from one side to the other. x is how far along the pull is, -1 … 1
export const SWIPE = pose({ L: [[0.20, 0.07, 0.33], [0.6, -0.9, -0.2], [0.35, 0.62, 0.7], [-0.15, -0.5, 0.85]], hl: "touch", face: { press: 0.2, browUpL: 0.3, smile: 0.3 }, lean: [0.03, 0.08, 0] }).v;
export const swipe = (x) => { const v = SWIPE.slice(0, 12); add(v, 0, x * 0.17, -Math.abs(x) * 0.02, -Math.abs(x) * 0.05); add(v, 6, x * 0.35, 0, 0); return v; };
export const OPEN = HAND.open, RELAXED = HAND.rest, SIDE = side;
export const POINTING = HAND.point;

// what is worth a glance in each chapter, in stage units (the frame of shared.js)
export const SUBJECTS = [
  [[-1.5, 8.5, 8], [2.6, 8.9, 5], [1.4, 2.7, 9], [0, 4.7, 0]],
  [[0.5, 5.5, 10.2], [4.0, 6, 11.4], [4.6, 9.4, 3.2], [0, 6.4, 28]],
  [[1.0, 8.1, 9.2], [-7, 6.6, 10.6], [5.4, 6.2, 10.4], [0, 4.7, 0]],
  [[0.95, 5.6, 10.2], [0.95, 4.8, 10.2], [6.2, 8.4, 6.5], [0, 6.4, 28]],
  [[0, 7, 10.5], [5.6, 5, 12.5], [0, 6.3, 28]],
];

// recorded clips: 42 numbers a frame, the arms and then the body, in the order of a pose
let motion;
export const loadMotion = () => (motion ??= fetch("/models/motion.bin").then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status))).then((b) => {
  const n = new DataView(b).getUint32(0, true);
  return { clips: JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), data: new Int16Array(b, 4 + n) };
}));
export const FPS = 15;
export const clipTime = (m, name) => m.clips[name][1] / FPS;
// writes a clip at a time into a pose; `loop` swings back and forth so it never jumps
export function sample(m, name, time, out, { arms = true, body = 1, loop = false } = {}) {
  const [from, n] = m.clips[name], last = n - 1.001;
  let f = Math.max(0, time) * FPS;
  if (loop) { f %= last * 2; if (f > last) f = last * 2 - f; } else f = Math.min(last, f);
  const i = Math.floor(f), k = f - i, a = (from + i) * 42, d = m.data;
  const at = (c) => (d[a + c] + (d[a + c + 42] - d[a + c]) * k) / 8192;
  if (arms) for (let c = 0; c < 24; c++) out[c] = at(c);
  for (let c = 0; c < 18; c++) out[AT.body + c] = at(24 + c) * body;
}
