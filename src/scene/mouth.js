import { BufferAttribute, BufferGeometry } from "three";

// His mouth is a crease between two lips, with nothing behind it. To talk, the jaw drops: the lower lip and the chin go down
// from corner to corner and the upper lip lifts a little. The strip of skin that stretches between the two rows that part
// is painted as the inside of a mouth: upper teeth under the lip, a tongue on the floor, dark behind them.
// Lengths are in the skin mesh's own units (0.91 m each): x to his left, y up, z out of the face.
// shortcut: built in the browser with the crease measured on this export of jason.glb, move it into tools/character/s8.py when the model is rebuilt
const LINE = 0.8008, RISE = 3, HALF = 0.034, OPEN = 0.013, LIFT = 0.16;
const smooth = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
// height above the crease, which climbs from the middle of the mouth to its corners
const above = (x, y) => y - LINE - RISE * Math.min(Math.abs(x), HALF) ** 2;
const gap = (x) => Math.max(0, 1 - (x / HALF) ** 2); // widest in the middle, narrowing to shut corners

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
  const move = low ? gap(x) * front + (jaw - gap(x) * front) * smooth(-h / 0.03) : -LIFT * Math.exp(-((h / 0.01) ** 2)) * gap(x) * front;
  out[1] = -OPEN * move;
  out[2] = -OPEN * (0.22 * Math.max(0, move) + 0.3 * rim * gap(x) * front); // the jaw swings back a little, the parting rows turn inward
  return out;
};

// A point on the two rows that part. The rows are a little ragged, so its move v is bent to end, fully open, on the smooth
// edge of its lip. Returns what the paint needs: 1, how far the point sits under the edge of the upper lip when shut, how
// much further per unit of opening, and how tall the opening is there
export const rimPaint = (x, y, z, v) => {
  const h = above(x, y), tall = (1 + LIFT) * OPEN * gap(x) * smooth((z - 0.05) / 0.03);
  v[1] -= h * Math.min(1, 4 * gap(x));
  return [1, -h, tall * LIFT / (1 + LIFT) - v[1], tall];
};

// adds the shape "talk" to the skin of a loaded character. The geometry is shared between copies, so it is built once.
export const addTalk = (scene) => {
  const skin = scene.getObjectByName("skin"), g = skin?.geometry;
  if (!g?.morphAttributes.position || !g.index) return scene;
  if (g.userData.talk === undefined) {
    const pos = g.attributes.position, nor = g.attributes.normal, ix = g.index, n = pos.count;
    const at = new Float32Array(n * 3), to = new Float32Array(n * 3), d = new Float32Array(n * 3), paint = new Float32Array(n * 4), low = new Uint8Array(n), rim = new Uint8Array(n), v = [0, 0, 0];
    const near = (i) => Math.abs(pos.getX(i)) < HALF && Math.abs(above(pos.getX(i), pos.getY(i))) < 0.006 && pos.getZ(i) > 0.07;
    for (let i = 0; i < n; i++) low[i] = lowerLip(pos.getX(i), pos.getY(i), nor.getY(i));
    // the rows that part are the corners of every triangle that has a foot on each lip
    for (let t = 0; t < ix.count; t += 3) { const a = ix.getX(t), b = ix.getX(t + 1), c = ix.getX(t + 2); if ((low[a] !== low[b] || low[b] !== low[c]) && near(a) && near(b) && near(c)) rim[a] = rim[b] = rim[c] = 1; }
    for (let i = 0; i < n; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i); talkDelta(x, y, z, low[i], rim[i], v);
      if (rim[i]) paint.set(rimPaint(x, y, z, v), i * 4);
      at.set([x, y, z], i * 3); to.set([x + v[0], y + v[1], z + v[2]], i * 3); d.set(v, i * 3);
    }
    // the light has to see the gap: the change in the normals, from the same mesh with the mouth open
    const normals = (p) => { const m = new BufferGeometry(); m.setIndex(g.index); m.setAttribute("position", new BufferAttribute(p, 3)); m.computeVertexNormals(); return m.attributes.normal.array; };
    const a = normals(at), b = normals(to), dn = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i++) dn[i] = rim[(i / 3) | 0] ? 0 : b[i] - a[i]; // the painted strip keeps the even light of the shut lips
    g.userData.talk = g.morphAttributes.position.push(new BufferAttribute(d, 3)) - 1;
    g.morphAttributes.normal?.push(new BufferAttribute(dn, 3));
    g.setAttribute("mouth", new BufferAttribute(paint, 4)); // read only by paintMouth
    // his smile lifts the corners in a straight line from the middle, which folds the mouth into a V: make the line an arc
    const smile = g.morphAttributes.position[skin.morphTargetDictionary.smile];
    if (smile) for (let i = 0; i < n; i++) { const x = pos.getX(i); smile.setY(i, smile.getY(i) * Math.min(1, Math.abs(x) / HALF)); }
  }
  if (skin.morphTargetDictionary.talk === undefined) { skin.morphTargetDictionary.talk = g.userData.talk; skin.morphTargetInfluences[g.userData.talk] = 0; }
  return scene;
};

// Paints the inside of the mouth on the skin's material. open: { value } holding the strength of "talk".
// Lengths are the mesh's units again: the teeth show 3.3 mm under the lip and are 8 mm wide, the tongue rises 3.1 mm in the middle.
const PAINT = `{
  float top = vMouth.y + vMouth.z * open, bottom = vMouth.w * open - top, x = abs(vMouthX), px = max(fwidth(top), 1e-5); // under the upper lip, over the lower
  float seam = abs(fract(x / 0.0088 + 0.5) - 0.5) * 0.0088; // distance to the nearest gap between two teeth
  float hang = 0.0036 - 0.0006 * exp(-seam * seam / 2.5e-7) - 0.0014 * smoothstep(0.014, 0.032, x);
  float teeth = 1.0 - smoothstep(-px, px, top - hang), tongue = 1.0 - smoothstep(-px, px, bottom - 0.0034 * (1.0 - x * x / 5.3e-4));
  vec3 inside = mix(vec3(0.06, 0.014, 0.018), vec3(0.3, 0.065, 0.07) * (1.0 - 0.5 * smoothstep(0.0, 0.004, bottom)), tongue);
  inside = mix(inside, vec3(0.8, 0.68, 0.52) * (0.6 + 0.4 * smoothstep(0.0, 0.0025, top)) * (1.0 - 0.5 * smoothstep(0.012, 0.032, x)) * (1.0 - 0.3 * exp(-seam * seam / 4e-8)), teeth);
  // lit like the skin around it: what falls on the strip, without the skin's own colour, sheen and glow
  outgoingLight = mix(outgoingLight, inside * totalDiffuse / max(material.diffuseColor, vec3(0.05)), step(0.9995, vMouth.x) * smoothstep(0.0, px, min(top, bottom)));
}`;
export const paintMouth = (material, open) => Object.assign(material, { onBeforeCompile: (sh) => {
  sh.uniforms.open = open;
  // the strip is lit as one flat face looking straight ahead: its own normals are those of the crease, and would streak it
  sh.vertexShader = "attribute vec4 mouth; varying vec4 vMouth; varying vec3 vMouthN; varying float vMouthX;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvMouth = mouth; vMouthX = position.x; vMouthN = normalMatrix * (skinMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xyz;");
  sh.fragmentShader = "uniform float open; varying vec4 vMouth; varying vec3 vMouthN; varying float vMouthX;\n" + sh.fragmentShader.replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nif (vMouth.x > 0.9995) normal = normalize(vMouthN);").replace("#include <opaque_fragment>", PAINT + "\n#include <opaque_fragment>");
} });

// how open the mouth is, a moment into a line: by the letter, shut on m, b, p, a space or a full stop
const SHAPES = { a: 1, o: 0.8, e: 0.6, u: 0.5, i: 0.45, m: 0, b: 0, p: 0, f: 0.15, v: 0.15 };
export const sayOpen = (text, seconds) => { const c = (text[Math.floor(seconds / 0.065)] ?? " ").toLowerCase(); return SHAPES[c] ?? (/[a-z]/.test(c) ? 0.35 : 0); };
