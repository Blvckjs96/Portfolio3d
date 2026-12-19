// What he does, chapter by chapter. A beat is either a recorded clip (motion.bin, see tools/character/motion.py) or a pose that
// keeps moving by itself; hands, face and gaze are always ours. A pose is one flat list of numbers, so blending, damping and scrolling between
// chapters are the same three lines for an arm, a finger, a brow or a breath.
// Arms are in his own frame (x = his left, y up, z = facing), in metres from the shoulder:
// wrist, where the elbow hangs, where the hand points, where the palm faces.

// per finger: three joints in degrees, then spread; the thumb has a twist as well. Same order for both hands.
const HAND = {
  rest: [12, 14, 8, 0, 15, 17, 9, 0, 18, 19, 10, 0, 20, 20, 10, 0, 0, 5, 5, 0, 0],
  open: [4, 6, 3, -3, 2, 5, 3, 0, 4, 7, 4, 2, 7, 10, 6, 5, -10, -2, -4, -10, 0],      // controls: open, never rigid
  work: [26, 22, 12, -3, 16, 18, 10, 0, 22, 24, 12, 2, 30, 26, 14, 5, 4, 10, 10, -4, 0], // shapes something in the air
  hold: [14, 22, 14, -4, 12, 22, 14, 0, 14, 24, 14, 3, 18, 26, 14, 7, -4, 8, 10, -10, 0], // carries the light
  point: [0, 3, 2, 0, 70, 92, 52, 0, 74, 94, 52, 0, 76, 92, 50, 0, 3, 46, 33, 27, 23],  // one finger
  think: [50, 66, 36, 0, 57, 71, 38, 0, 62, 73, 40, 0, 64, 73, 38, 0, 5, -4, 34, 7, 4], // loose fist
  palm: [-5, 1, 0, -2, -6, 0, 0, 0, -5, 1, 0, 2, -4, 2, 0, 4, -6, 0, -6, -8, 0],        // approves
};
const FACE = ["smile", "sad", "press", "browUpL", "browUpR", "browDown", "browSad", "lid"];
export const MORPHS = FACE.slice(0, 7);
export const AT = { L: 0, R: 12, handL: 24, handR: 45, face: 66, lid: 73, lean: 74, head: 77, up: 79, breath: 80, orb: 81, body: 82 };
const side = { L: [[0.06, -0.44, 0.07], [0.4, -0.6, -0.7], [0.02, -1, 0.14], [-1, 0, 0.1]], R: [[-0.06, -0.44, 0.07], [-0.4, -0.6, -0.7], [-0.02, -1, 0.14], [1, 0, 0.1]] };
const pose = ({ L = side.L, R = side.R, hl = "rest", hr = "rest", face = {}, lean = [0, 0, 0], head = [0, 0], up = 0, breath = 1, orb = 0, live, clip, body, time = [4, 7] }) =>
  ({ v: Float32Array.from([...L.flat(), ...R.flat(), ...HAND[hl], ...HAND[hr], ...FACE.map((k) => face[k] ?? 0), ...lean, ...head, up, breath, orb, ...Array(18).fill(0)]), live, clip, body, time });
export const SIZE = 100;
// how fast each part answers: fingers first, then arms, then the weight of the body
export const RATE = Float32Array.from({ length: SIZE }, (_, i) => (i < 24 ? 13 : i < 66 ? 11 - ((i - 24) % 21 >> 2) * 0.8 : i < 74 ? 5 : i < 82 ? 3 : 10));

const add = (v, i, x, y, z) => { v[i] += x; v[i + 1] += y; v[i + 2] += z; };
const ripple = (v, at, t, k = 12) => { for (let f = 0; f < 4; f++) { const b = Math.max(0, Math.sin(t * 5.2 - f * 0.9)) * Math.max(0, Math.sin(t * 0.8)); v[at + f * 4] += b * k; v[at + f * 4 + 1] += b * k * 0.8; } };

const conduct = { L: [[0.12, -0.11, 0.29], [0.5, -0.9, -0.2], [0.45, 0.75, 0.45], [-0.1, -0.2, 0.95]], hl: "open" };
const atChin = { R: [[0.09, 0.05, 0.225], [-0.5, -1, 0.3], [0.42, 0.9, -0.12], [0.35, -0.15, -0.9]], hr: "think" };
// the back of the hand on the forehead
const WIPE = [0.055, 0.245, 0.19, -0.9, -0.7, 0.2, 0.75, 0.45, -0.35, 0.05, -0.25, -0.95];
export const ACTS = [
  // hero: at ease. Says hello, then conducts the panels while the light rests in his palm
  [
    pose({ clip: "greet", hl: "rest", hr: "palm", face: { smile: 0.95, browUpL: 0.45, browUpR: 0.45 },
      live: (v) => { const k = Math.min(1, Math.max(0, (v[AT.R + 1] + 0.12) * 4)); add(v, AT.R, -0.11 * k, 0.02 * k, -0.02 * k); } }), // the wave stays beside his face, never over it
    pose({ ...conduct, R: [[-0.15, -0.12, 0.27], [-0.5, -0.9, -0.1], [-0.75, 0.3, 0.5], [0.12, 0.92, 0.38]], hr: "hold", face: { smile: 0.6, browUpL: 0.12 }, lean: [0, 0, -0.015], orb: 1, time: [6, 9],
      live: (v, t) => { const b = Math.sin(t * 1.1), u = Math.sin(t * 1.7 + 1); add(v, AT.L, b * 0.05, u * 0.04, Math.cos(t * 1.1) * 0.04); add(v, AT.L + 6, b * 0.2, u * 0.16, 0); add(v, AT.R, Math.sin(t * 1.3) * 0.02, Math.sin(t * 1.9) * 0.02, 0); } }),
    pose({ L: [[0.15, -0.20, 0.29], [0.5, -0.9, -0.2], [0.45, 0.25, 0.85], [-0.1, 0.8, 0.5]], hl: "open", R: [[-0.22, 0.13, 0.15], [-0.9, -0.6, -0.1], [-0.5, 0.75, 0.4], [0.15, 0.6, 0.78]], hr: "hold", face: { smile: 0.75, browUpR: 0.3 }, lean: [-0.01, 0, 0.03], head: [0, -0.05], orb: 1, time: [4, 6],
      live: (v, t) => { add(v, AT.R, 0, Math.sin(t * 1.6) * 0.02, 0); add(v, AT.L, Math.sin(t * 0.9) * 0.03, 0, 0); } }),
  ],
  // projects: concentrated. Shapes the data with both hands, checks a screen, weighs it up
  [
    pose({ clip: "operate", hl: "open", hr: "open", face: { press: 0.6, browDown: 0.65, lid: 0.08 }, live: (v, t) => { add(v, AT.L, 0.07, 0.03, 0.02); add(v, AT.R, -0.07, -0.01, 0.02); ripple(v, AT.handL, t, 10); ripple(v, AT.handR, t + 1.3, 10); } }), // hands apart: there is a screen between them
    pose({ L: [[0.02, -0.13, 0.33], [0.7, -0.9, -0.2], [0.15, 0.35, 1], [-0.75, 0.55, 0.2]], hl: "work", R: [[-0.01, -0.17, 0.31], [-0.7, -0.9, -0.2], [0, 0.3, 1], [0.7, 0.65, 0.2]], hr: "work", face: { press: 0.65, browDown: 0.7, lid: 0.1 }, lean: [0.05, 0, 0], head: [-0.06, 0], time: [5, 8],
      live: (v, t) => { const b = Math.sin(t * 1.25), u = Math.cos(t * 0.9); add(v, AT.L, b * 0.05, u * 0.045, -b * 0.02); add(v, AT.R, b * 0.045, -u * 0.045, b * 0.02); ripple(v, AT.handL, t); ripple(v, AT.handR, t + 1.3); } }),
    pose({ L: [[0.32, 0.0, 0.22], [0.4, -0.9, -0.3], [0.9, 0.25, 0.35], [-0.15, 0.5, 0.8]], hl: "open", R: [[-0.02, -0.20, 0.27], [-0.7, -0.9, -0.2], [0.2, 0.2, 1], [0.6, 0.75, 0]], hr: "work", face: { press: 0.3, browDown: 0.35, browUpL: 0.35 }, lean: [0.02, 0.08, 0], time: [3.5, 5],
      live: (v, t) => { add(v, AT.L, Math.sin(t * 0.9) * 0.04, Math.sin(t * 1.3) * 0.03, 0); ripple(v, AT.handR, t, 9); } }),
    pose({ L: [[-0.17, -0.235, 0.19], [0.8, -0.8, 0], [-1, 0.1, 0.12], [0.05, -0.1, -1]], hl: "rest", ...atChin, body: "think", face: { press: 0.55, browDown: 0.3, browUpL: 0.75, lid: 0.06 }, lean: [0.01, 0, 0.02], head: [0.03, 0.06], time: [4, 5.5] }),
  ],
  // about: thoughtful, hand to the chin; then shows what he means
  [
    pose({ L: [[-0.17, -0.235, 0.19], [0.8, -0.8, 0], [-1, 0.1, 0.12], [0.05, -0.1, -1]], hl: "rest", ...atChin, body: "think", face: { press: 0.35, browUpL: 0.6, browUpR: 0.1, browSad: 0.15, lid: 0.08 }, lean: [-0.01, 0, 0.03], head: [0.05, 0.09], time: [6, 9],
      live: (v, t) => { const k = Math.max(0, Math.sin(t * 2.4)) * Math.max(0, Math.sin(t * 0.5)); v[AT.handR] -= k * 16; v[AT.handR + 1] -= k * 12; } }),
    pose({ L: [[0.29, -0.08, 0.24], [0.4, -0.9, -0.3], [0.85, 0.3, 0.45], [-0.1, 0.65, 0.7]], hl: "open", R: side.R, face: { smile: 0.5, browUpL: 0.3, browUpR: 0.3 }, lean: [0, 0.06, -0.02], head: [0, -0.04], time: [4.5, 6.5],
      live: (v, t) => { add(v, AT.L, Math.sin(t * 0.8) * 0.03, Math.sin(t * 1.2) * 0.025, 0); } }),
  ],
  // experience: at work, follows the line with one finger. Scrolling on, it wears him down a little and he picks himself up (TIRED)
  [
    pose({ L: [[0.34, 0.05, 0.22], [0.4, -0.9, -0.3], [0.9, 0.3, 0.35], [0.1, -0.85, 0.5]], hl: "point", R: [[0.02, -0.22, 0.24], [-0.7, -0.9, -0.2], [0.55, 0.1, 0.8], [0.4, 0.85, 0.1]], hr: "work", face: { press: 0.35, browDown: 0.45 }, lean: [0.03, 0.05, 0], time: [5, 7],
      live: (v, t) => { const k = Math.sin(t * 0.7); add(v, AT.L, k * 0.02, k * 0.03, 0); add(v, AT.L + 6, 0, k * 0.16, -k * 0.1); ripple(v, AT.handR, t, 10); } }),
    pose({ L: [[0.30, -0.10, 0.23], [0.4, -0.9, -0.3], [0.85, 0.2, 0.45], [-0.1, 0.7, 0.65]], hl: "open", R: side.R, face: { smile: 0.35, browUpR: 0.25 }, lean: [0, 0.05, -0.02], time: [3.5, 5],
      live: (v, t) => { add(v, AT.L, Math.sin(t) * 0.03, Math.cos(t * 1.3) * 0.02, 0); } }),
    pose({ clip: "tired", hl: "rest", hr: "rest", breath: 1.9,
      live: (v, t, u) => { const low = u < 0.62 ? 1 : Math.max(0, 1 - (u - 0.62) / 0.12), well = Math.max(0, (u - 0.7) / 0.3); v[AT.face + 6] = low; v[AT.face + 1] = low * 0.65; v[AT.face + 7] = low * 0.32; v[AT.face] = well * 0.6; v[AT.up] = -low * 0.6;
        const w = Math.min(1, Math.max(0, Math.min((u - 0.1) / 0.1, (0.52 - u) / 0.1))); for (let i = 0; i < 12; i++) v[AT.R + i] += (WIPE[i] - v[AT.R + i]) * w; v[AT.R] += Math.sin(t * 5) * 0.02 * w; } }),
  ],
  // contact: upright, attentive, waits for the message
  [
    pose({ L: [[0.31, -0.06, 0.22], [0.4, -0.9, -0.3], [0.85, 0.35, 0.4], [0.1, 0.45, 0.85]], hl: "open", R: [[-0.03, -0.24, 0.22], [-0.7, -0.9, -0.2], [0.6, 0.05, 0.75], [0.35, 0.3, -0.85]], hr: "rest", face: { smile: 0.5, browUpL: 0.15, browUpR: 0.15 }, lean: [-0.015, 0.03, 0], time: [6, 9],
      live: (v, t) => { add(v, AT.L, Math.sin(t * 0.9) * 0.025, Math.sin(t * 1.3) * 0.02, 0); } }),
    pose({ L: [[-0.02, -0.22, 0.23], [0.7, -0.9, -0.2], [-0.6, 0.05, 0.75], [-0.35, 0.3, -0.85]], hl: "rest", R: [[0.02, -0.25, 0.24], [-0.7, -0.9, -0.2], [0.6, 0.0, 0.75], [0.35, 0.35, -0.85]], hr: "rest", face: { smile: 0.35, browUpL: 0.3 }, lean: [0, 0, 0.02], head: [0, 0.05], time: [4, 6] }),
    pose({ clip: "talk", hl: "open", hr: "rest", face: { smile: 0.6, browUpL: 0.25, browUpR: 0.25 } }),
    pose({ clip: "wait", hl: "rest", hr: "rest", face: { smile: 0.4, browUpR: 0.25 } }),
  ],
];
// the decision, laid over whatever he was doing
export const APPROVE = pose({ L: [[0.27, -0.16, 0.24], [0.4, -0.9, -0.3], [0.85, 0.15, 0.5], [0, 0.75, 0.6]], hl: "open", R: [[-0.16, 0.25, 0.20], [-0.9, -0.8, 0], [-0.05, 1, 0.06], [0.06, 0.0, 1]], hr: "palm", face: { smile: 0.6, browDown: 0.35, press: 0.1 }, lean: [-0.03, 0, 0], head: [0.03, 0], up: 0.4, orb: 1 }).v;
export const POINTING = HAND.point;

// what is worth a glance in each chapter, in stage units (the frame of shared.js)
export const SUBJECTS = [
  [[-2.6, 8.4, 0], [2.4, 8.6, -0.8], [-2.6, 5.2, 0], [0, 7, 14]],
  [[3.9, 6.8, 0], [-4.3, 6, -0.7], [8.1, 5.9, -0.6], [0, 5.4, 4]],
  [[3.4, 7.6, -5], [6.2, 6, -0.5], [1, 9.5, 6], [0, 6.6, 15]],
  [[4.3, 6.6, 0.2], [7.3, 7.4, -0.3], [10.3, 6.5, 0.2], [13.4, 7.3, -0.4]],
  [[3.8, 6.7, 0.4], [10.5, 5.2, 3], [1.6, 6.3, 16]],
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
