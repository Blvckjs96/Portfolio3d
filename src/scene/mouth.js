import { BufferAttribute, BufferGeometry } from "three";

// His mouth is a crease between two lips, with nothing behind it. To talk, the jaw drops: the lower lip and the chin go down
// from corner to corner, the upper lip lifts a little, and the two rows of skin that part are painted dark, so the strip
// between them reads as the inside of a mouth.
// Lengths are in the skin mesh's own units (0.91 m each): x to his left, y up, z out of the face.
// shortcut: built in the browser with the crease measured on this export of jason.glb, move it into tools/character/s8.py when the model is rebuilt
const LINE = 0.8008, RISE = 3, HALF = 0.034, OPEN = 0.013, DARK = [0.17, 0.06, 0.055];
const smooth = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
// height above the crease, which climbs from the middle of the mouth to its corners
const above = (x, y) => y - LINE - RISE * Math.min(Math.abs(x), HALF) ** 2;
const gap = (x) => Math.max(0, 1 - (x / HALF) ** 2) ** 1.3; // widest in the middle, narrowing to shut corners

// which side of the mouth a point is on: 1 for the lower lip and the jaw. Close to the crease the measured line is not
// exact, so there the surface decides: the underside of the upper lip faces down (ny is the y of its normal)
export const lowerLip = (x, y, ny) => { const h = above(x, y); return Math.abs(h) < 0.004 ? +(ny > -0.12) : +(h < 0); };

// how far a point of the face moves when the mouth is fully open. low: its lowerLip. rim: 1 on the two rows that part
export const talkDelta = (x, y, z, low, rim = 0, out = [0, 0, 0]) => {
  out[0] = out[1] = out[2] = 0;
  const h = above(x, y), front = smooth((z - 0.05) / 0.03);
  if (z < 0.01 || h > 0.03 || h < -0.11) return out;
  // the jaw hinges by the ears: the chin drops all the way, the sides of the jaw less the further back they sit, the neck stays
  const jaw = smooth((z - 0.01) / 0.09) * (1 - smooth((-h - 0.07) / 0.04));
  const move = low ? gap(x) * front + (jaw - gap(x) * front) * smooth(-h / 0.03) : -0.16 * Math.exp(-((h / 0.01) ** 2)) * gap(x) * front;
  out[1] = -OPEN * move;
  out[2] = -OPEN * (0.22 * Math.max(0, move) + 0.3 * rim * gap(x) * front); // the jaw swings back a little, the parting rows turn inward
  return out;
};

// adds the shape "talk" to the skin of a loaded character. The geometry is shared between copies, so it is built once.
export const addTalk = (scene) => {
  const skin = scene.getObjectByName("skin"), g = skin?.geometry;
  if (!g?.morphAttributes.position || !g.index) return scene;
  if (g.userData.talk === undefined) {
    const pos = g.attributes.position, nor = g.attributes.normal, ix = g.index, n = pos.count;
    const at = new Float32Array(n * 3), to = new Float32Array(n * 3), d = new Float32Array(n * 3), tint = new Float32Array(n * 3).fill(1), low = new Uint8Array(n), rim = new Uint8Array(n), v = [0, 0, 0];
    const near = (i) => Math.abs(pos.getX(i)) < HALF && Math.abs(above(pos.getX(i), pos.getY(i))) < 0.006 && pos.getZ(i) > 0.07;
    for (let i = 0; i < n; i++) low[i] = lowerLip(pos.getX(i), pos.getY(i), nor.getY(i));
    // the rows that part are the corners of every triangle that has a foot on each lip
    for (let t = 0; t < ix.count; t += 3) { const a = ix.getX(t), b = ix.getX(t + 1), c = ix.getX(t + 2); if ((low[a] !== low[b] || low[b] !== low[c]) && near(a) && near(b) && near(c)) rim[a] = rim[b] = rim[c] = 1; }
    for (let i = 0; i < n; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i); talkDelta(x, y, z, low[i], rim[i], v);
      at.set([x, y, z], i * 3); to.set([x + v[0], y + v[1], z + v[2]], i * 3); d.set(v, i * 3);
      if (rim[i]) { const k = smooth(gap(x) / 0.25); tint.set(DARK.map((c) => 1 + (c - 1) * k), i * 3); }
    }
    // the light has to see the gap: the change in the normals, from the same mesh with the mouth open
    const normals = (p) => { const m = new BufferGeometry(); m.setIndex(g.index); m.setAttribute("position", new BufferAttribute(p, 3)); m.computeVertexNormals(); return m.attributes.normal.array; };
    const a = normals(at), b = normals(to), dn = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i++) dn[i] = b[i] - a[i];
    g.userData.talk = g.morphAttributes.position.push(new BufferAttribute(d, 3)) - 1;
    g.morphAttributes.normal?.push(new BufferAttribute(dn, 3));
    g.setAttribute("color", new BufferAttribute(tint, 3)); // read only by a material with vertexColors
    // his smile lifts the corners in a straight line from the middle, which folds the mouth into a V at full strength: round the middle
    const smile = g.morphAttributes.position[skin.morphTargetDictionary.smile];
    if (smile) for (let i = 0; i < n; i++) { const x = pos.getX(i); smile.setY(i, smile.getY(i) * Math.abs(x) / Math.hypot(x, 0.012)); }
  }
  if (skin.morphTargetDictionary.talk === undefined) { skin.morphTargetDictionary.talk = g.userData.talk; skin.morphTargetInfluences[g.userData.talk] = 0; }
  return scene;
};

// how open the mouth is, a moment into a line: wide on a vowel, half on a consonant, shut on a space or a full stop
export const sayOpen = (text, seconds) => { const c = text[Math.floor(seconds / 0.065)] ?? " "; return /[aeiou]/i.test(c) ? 1 : /[a-z]/i.test(c) ? 0.4 : 0; };
