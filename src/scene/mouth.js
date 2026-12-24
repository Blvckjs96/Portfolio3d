import { BufferAttribute, BufferGeometry } from "three";

// His mouth is a crease between two lips, with nothing behind it. To talk, the lower lip and the chin drop away from the crease,
// the upper lip lifts a little, and the skin in the crease, which is painted dark, stretches into the gap.
// Lengths are in the skin mesh's own units (0.91 m each): x to his left, y up, z out of the face.
// shortcut: built in the browser with LINE measured on this export of jason.glb, move it into tools/character/s8.py when the model is rebuilt
const LINE = 0.8008, HALF = 0.021, OPEN = 0.011;
const smooth = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

// how far a point of the face moves when the mouth is fully open, and how dark it is painted (0 to 1)
export const talkDelta = (x, y, z, out = [0, 0, 0, 0]) => {
  out[0] = out[1] = out[2] = out[3] = 0;
  const h = y - LINE, front = smooth((z - 0.05) / 0.03);
  if (!front || h > 0.03 || h < -0.11 || Math.abs(x) > 0.09) return out;
  const gap = Math.max(0, 1 - (x / HALF) ** 2) ** 0.75;                      // widest in the middle, shut at the corners
  const jaw = Math.exp(-((x / 0.04) ** 2)) * (1 - smooth((-h - 0.05) / 0.05)); // the chin goes with the lip, the neck stays
  const low = smooth((0.0003 - h) / 0.0012) * (gap + (jaw - gap) * smooth(-h / 0.03)) * front;
  const up = smooth((h + 0.0003) / 0.0012) * Math.exp(-((h / 0.01) ** 2)) * gap * front;
  out[1] = OPEN * (0.16 * up - low);
  out[3] = 0.9 * gap * front * Math.exp(-((h / 0.0009) ** 2));
  out[2] = -OPEN * (0.22 * low + 0.6 * gap * front * Math.exp(-((h / 0.0016) ** 2)));
  return out;
};

// adds the shape "talk" to the skin of a loaded character. The geometry is shared between copies, so it is built once.
export const addTalk = (scene) => {
  const skin = scene.getObjectByName("skin"), g = skin?.geometry;
  if (!g?.morphAttributes.position || !g.index) return scene;
  if (g.userData.talk === undefined) {
    const pos = g.attributes.position, n = pos.count, at = new Float32Array(n * 3), to = new Float32Array(n * 3), d = new Float32Array(n * 3), tint = new Float32Array(n * 3), v = [0, 0, 0, 0];
    for (let i = 0; i < n; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i); talkDelta(x, y, z, v);
      at.set([x, y, z], i * 3); to.set([x + v[0], y + v[1], z + v[2]], i * 3); d.set(v.slice(0, 3), i * 3); tint.fill(1 - v[3], i * 3, i * 3 + 3);
    }
    // the light has to see the gap: the change in the normals, from the same mesh with the mouth open
    const normals = (p) => { const m = new BufferGeometry(); m.setIndex(g.index); m.setAttribute("position", new BufferAttribute(p, 3)); m.computeVertexNormals(); return m.attributes.normal.array; };
    const a = normals(at), b = normals(to), dn = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i++) dn[i] = b[i] - a[i];
    g.userData.talk = g.morphAttributes.position.push(new BufferAttribute(d, 3)) - 1;
    g.morphAttributes.normal?.push(new BufferAttribute(dn, 3));
    g.setAttribute("color", new BufferAttribute(tint, 3)); // read only by a material with vertexColors
  }
  if (skin.morphTargetDictionary.talk === undefined) { skin.morphTargetDictionary.talk = g.userData.talk; skin.morphTargetInfluences[g.userData.talk] = 0; }
  return scene;
};

// how open the mouth is, a moment into a line: wide on a vowel, half on a consonant, shut on a space or a full stop
export const sayOpen = (text, seconds) => { const c = text[Math.floor(seconds / 0.065)] ?? " "; return /[aeiou]/i.test(c) ? 1 : /[a-z]/i.test(c) ? 0.4 : 0; };
