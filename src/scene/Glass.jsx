import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import { CORE, TEAL, awayFrom, clamp01, glow, smooth, studio } from "./shared";

const LIGHT = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false };

// Light from behind. c is where the core stands behind the plane of the glass as the lens sees it; the edge nearest to it burns,
// the far ones hardly. Once the glass covers the core, light comes round its edges as well (Beam).
const BEHIND = `uniform vec3 core; uniform vec2 size;
    vec2 seen(){ mat4 m = inverse(modelMatrix); vec3 e = (m * vec4(cameraPosition, 1.)).xyz, s = (m * vec4(core, 1.)).xyz; return mix(e, s, e.z / max(e.z - s.z, .1)).xy; }`;
const NEAR = `float box(vec2 p){ vec2 q = abs(p) - size * .5 + .17; return min(max(q.x, q.y), 0.) + length(max(q, 0.)) - .17; }
    float near(vec2 p, vec2 c){ float m = .25 * min(size.x, size.y), w = (abs(box(c)) + m) / (length(p - c) + m); return min(1.2, w * w * w); }`;

// Rim, bevel and sheen of a slab, drawn from its own rounded-rectangle distance. It only adds light.
// flash turns the rim amber: the moment a person decides.
const FACE = {
  vertexShader: `varying vec2 u, c; ${BEHIND} void main(){ u = uv; c = seen() / (abs(position.xy) * 2.) * (size + .02); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragmentShader: `uniform float hover, sweep, flash, show, back; uniform vec2 size; varying vec2 u, c; ${NEAR}
    void main(){ vec2 p = (u - .5) * (size + .02); float d = box(p), i = -d; if (i < 0.) discard;
      vec2 n = normalize(vec2(box(p + vec2(.004, 0.)) - d, box(p + vec2(0., .004)) - d) + 1e-5);
      float l = dot(n, normalize(vec2(-.6, .8))), lit = .42 + 1.25 * max(0., l) + .7 * max(0., -l), burn = back * near(p, c); lit = lit * (1. - .6 * back) + burn * 2.6;
      vec3 rim = exp(-pow((vec3(i) - vec3(.014, .021, .029)) / .009, vec3(2.)));
      vec3 bend = exp(-pow((vec3(i) - vec3(.078, .090, .104)) / .016, vec3(2.))) * .12;
      float bevel = exp(-i / .06) * .10, s = p.x * .55 + p.y - sweep;
      float sheen = (exp(-pow((s - .32) / .13, 2.)) + .5 * exp(-pow((s - .62) / .05, 2.))) * .030;
      vec3 body = mix(vec3(.004, .016, .020), vec3(.014, .045, .052), u.y);
      vec3 col = body + ((rim + bend) * lit * vec3(.85, 1., 1.05) + vec3(.35, .9, .95) * bevel * lit + sheen) * (1. + hover * .8);
      col += vec3(.45, .95, 1.) * burn * (exp(-i / .035) * 1.1 + exp(-i / .16) * .16);
      col += vec3(1., .42, .06) * (exp(-i / .035) * 2.6 + exp(-i / .16) * .5) * flash;
      gl_FragColor = vec4(col * show, 1.); }`,
};

// A slab of clear liquid glass; children sit on its front face. It bends what is behind it only while its chapter is near:
// seen from across the hall that is invisible, and a bent copy of whoever stands in front of it is not.
export function Slab({ w, h, depth = 0.14, uniforms, chapter, children }) {
  const body = useRef();
  useFrame(() => { body.current.visible = awayFrom(chapter) < 0.6; });
  // RoundedBox leaves triangles without area or normal. One that still lands on a pixel gives NaN there, and the bloom spreads it: a black frame.
  useLayoutEffect(() => {
    const g = body.current.geometry, p = g.attributes.position, keep = [], T = new THREE.Triangle();
    for (let i = 0; i < p.count; i += 3) if (T.setFromAttributeAndIndices(p, i, i + 1, i + 2).getArea() > 1e-9) keep.push(i, i + 1, i + 2);
    g.setIndex(keep);
  }, [w, h, depth]);
  return (
    <>
      <RoundedBox ref={body} args={[w - 0.08, h - 0.08, depth]} radius={Math.min(0.065, depth * 0.46)} smoothness={5} layers={1}>
        <meshPhysicalMaterial color="#ffffff" transmission={1} thickness={0.9} roughness={0.04} ior={1.42} dispersion={4} envMap={studio()} envMapIntensity={0.22} specularIntensity={0.12} fog={false} />
      </RoundedBox>
      <mesh position={[0, 0, depth / 2 + 0.006]} raycast={() => null}>
        <planeGeometry args={[w + 0.02, h + 0.02]} />
        <shaderMaterial args={[{ ...FACE, uniforms }]} side={THREE.DoubleSide} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>
      {children}
    </>
  );
}

// ---- the core projects every box: a cone of light from its heart to the edges of the glass, with rays and dust in it -----------
// It is a child of the box, so it always fits it. It ends behind the glass: never across the words.
const NOISE = "float h1(float n){ return fract(sin(n * 91.345) * 47453.5453); } float n1(float x){ float i = floor(x), f = fract(x); return mix(h1(i), h1(i + 1.), f * f * (3. - 2. * f)); }";
const BEAM = {
  vertexShader: `uniform vec3 core; uniform vec2 size; varying float t, q, far, end;
    void main(){ t = uv.x; q = uv.y * 2. - 1.; vec2 k = vec2(projectionMatrix[1][1] / projectionMatrix[0][0], 1.); mat4 m = projectionMatrix * modelViewMatrix;
      vec4 a = projectionMatrix * viewMatrix * vec4(core, 1.), c = m * vec4(0., 0., 0., 1.); vec2 o = c.xy / c.w * k, d = o - a.xy / a.w * k; end = length(d); d /= max(end, 1e-4); vec2 n = vec2(-d.y, d.x);
      float lo = 0., hi = 0.; for (int i = 0; i < 4; i++) { vec4 e = m * vec4(size * vec2(i < 2 ? -.5 : .5, (i == 0 || i == 2) ? -.5 : .5), 0., 1.); float s = dot(e.xy / e.w * k - o, n); lo = min(lo, s); hi = max(hi, s); }
      vec4 p = mix(a, c, t); p.xy += n / k * mix(sign(q) * .16 * projectionMatrix[1][1], (q < 0. ? lo : hi) * c.w, t) * abs(q); far = p.w; gl_Position = p; }`,
  fragmentShader: `uniform float time, on, idle, head, show, seed; uniform vec3 tint; varying float t, q, far, end; ${NOISE}
    void main(){ float x = abs(q), soft = smoothstep(1., .25, x), r = q * 4. + seed * 7.;
      float rays = (.25 + 1.2 * n1(r + time * .13)) * (.5 + .8 * n1(r * 3.7 - time * .21)), fall = .42 + 1.9 * exp(-max(0., t - .2) * 4.5); // the first fifth is inside the crystal
      float out_ = smoothstep(head + .04, head - .10, t), front = exp(-pow((t - head) * 11., 2.)) * step(head, 1.15);
      vec2 g = vec2(q * (1.5 + t * 7.), t * 15. - time * .35), c = floor(g), f = fract(g) - .5; float id = h1(c.x * 7.3 + c.y * 31.7 + seed), a = id * 6.28 + time * .4;
      float mote = smoothstep(.13, .0, length(f - vec2(cos(a), sin(a)) * .26)) * step(.72, id) * (.5 + .5 * sin(time * 1.7 + id * 40.));
      float body = soft * rays * fall, light = body * (idle + on * out_) + (soft * front * .9 + mote * soft * 1.3 * out_) * on + mote * soft * idle * .5;
      vec3 col = mix(tint, vec3(.85, 1., 1.), .75 * exp(-max(0., t - .2) * 6.)) * light * show * smoothstep(0., .05, t) * smoothstep(.02, .16, end) * exp(-far * .012);
      gl_FragColor = vec4(max(vec3(0.), col + (h1(gl_FragCoord.x * .013 + gl_FragCoord.y * 1.7) - .5) * .004 * step(.001, light)), 1.); }`,
};
// What the glass does not stop: a band round its outline, brightest at the edge nearest the core, with rays that run away from it
const SPILL = {
  vertexShader: `varying vec2 p, c; varying float t, cover; ${BEHIND} ${NEAR}
    void main(){ p = position.xy; t = uv.y; c = seen(); cover = smoothstep(.35, -.35, box(c) / min(size.x, size.y)); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragmentShader: `uniform float time, level; uniform vec2 size; uniform vec3 tint; varying vec2 p, c; varying float t, cover; ${NEAR} ${NOISE}
    void main(){ vec2 d = normalize(p - c + 1e-4); float rays = n1(d.x * 9. + d.y * 4. + time * .16) * n1(d.y * 13. - d.x * 6. - time * .11 + 50.);
      float light = (exp(-t * 16.) * 1.1 + exp(-t * 4.) * (.12 + 1.5 * rays)) * (1. - t) * near(p, c) * cover * level;
      gl_FragColor = vec4(mix(tint, vec3(.8, 1., 1.), exp(-t * 14.) * .6) * light + (h1(gl_FragCoord.x * .013 + gl_FragCoord.y * 1.7) - .5) * .004 * step(.001, light), 1.); }`,
};
const slab = (w, h) => { const s = new THREE.Shape(), x = w / 2, y = h / 2, r = 0.17; s.moveTo(r - x, -y); s.lineTo(x - r, -y); s.absarc(x - r, r - y, r, -Math.PI / 2, 0); s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2); s.lineTo(r - x, y); s.absarc(r - x, y - r, r, Math.PI / 2, Math.PI); s.lineTo(-x, r - y); s.absarc(r - x, r - y, r, Math.PI, Math.PI * 1.5); return s; };
function band(shape, reach) {
  const P = shape.getSpacedPoints(160).slice(0, -1), n = P.length, turn = THREE.ShapeUtils.isClockWise(P) ? -1 : 1, pos = [], uv = [], index = [];
  for (let i = 0; i <= n; i++) { const a = P[(i + n - 2) % n], b = P[(i + 2) % n], q = P[i % n], l = Math.hypot(b.x - a.x, b.y - a.y) * turn; for (const t of [0, 1]) { pos.push(q.x + ((b.y - a.y) / l) * reach * t, q.y - ((b.x - a.x) / l) * reach * t, 0); uv.push(0, t); } if (i < n) index.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2); }
  return new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)).setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)).setIndex(index);
}
// face: the uniforms of the slab it lights. shape: the outline, when the thing is no slab.
// drive(uniforms, clock) sets show (is the chapter here), on (this box is being projected) and head (how far the light has come, 0 … 1)
export function Beam({ w, h, seed = 0, idle = 0.2, face, shape, drive }) {
  const mesh = useRef(), spill = useRef(), round = useMemo(() => band(shape ?? slab(w, h), Math.min(w, h) * 0.5), [w, h, shape]), uniforms = useMemo(() => ({ core: { value: CORE }, size: { value: new THREE.Vector2(w, h) }, time: { value: 0 }, on: { value: 0 }, idle: { value: idle }, head: { value: 2 }, show: { value: 0 }, seed: { value: seed }, tint: { value: glow(TEAL, 1.25) }, level: { value: 0 } }), [w, h, seed, idle]);
  useFrame(({ clock }) => { const u = uniforms; u.time.value = clock.elapsedTime; drive(u, clock); mesh.current.visible = u.show.value * Math.max(u.on.value, u.idle.value) > 0.004;
    u.level.value = u.show.value * (u.idle.value * 1.5 + u.on.value * smooth(clamp01((u.head.value - 0.7) * 3))); spill.current.visible = u.level.value > 0.004; if (face) face.back.value = Math.min(1, u.level.value); });
  return <><mesh ref={spill} geometry={round} layers={1} position-z={-0.08} raycast={() => null}><shaderMaterial args={[{ ...SPILL, uniforms }]} {...LIGHT} /></mesh><mesh ref={mesh} layers={1} frustumCulled={false} raycast={() => null}><planeGeometry args={[1, 1, 48, 4]} /><shaderMaterial args={[{ ...BEAM, uniforms }]} {...LIGHT} /></mesh></>;
}

// ---- a message on its way: one spark with a tail, along a curve between two live points. Nothing is drawn while it is not travelling -----
const SPARK = {
  vertexShader: `uniform vec3 a, b, c; varying vec2 u;
    void main(){ u = uv; float t = uv.x, k = 1. - t; vec3 p = k * k * a + 2. * k * t * b + t * t * c, d = 2. * k * (b - a) + 2. * t * (c - b);
      vec4 m = viewMatrix * vec4(p, 1.); vec3 side = normalize(cross((viewMatrix * vec4(d, 0.)).xyz, m.xyz)); gl_Position = projectionMatrix * vec4(m.xyz + side * (uv.y - .5) * .9, 1.); }`,
  fragmentShader: `uniform float head; uniform vec3 tint; varying vec2 u;
    void main(){ float y = (u.y - .5) * 2., s = u.x - head, tail = s > 0. ? exp(-s * s * 2600.) : exp(s * 7.);
      float light = (exp(-y * y * 260.) * 1.5 + exp(-y * y * 26.) * .28) * tail + exp(-(s * s * 900. + y * y * 34.)) * 1.2;
      gl_FragColor = vec4(tint * light * smoothstep(0., .03, u.x) * smoothstep(1., .98, u.x) * smoothstep(1., .8, abs(y)), 1.); }`,
};
export function Spark({ from, to, bend, drive }) {
  const mesh = useRef(), uniforms = useMemo(() => ({ a: { value: from }, b: { value: new THREE.Vector3() }, c: { value: to }, head: { value: -9 }, tint: { value: glow(TEAL, 1.9) } }), [from, to]);
  useFrame(() => { const u = uniforms; drive(u); u.b.value.copy(from).lerp(to, 0.5).add(bend); mesh.current.visible = u.head.value > -0.1 && u.head.value < 1.6; });
  return <mesh ref={mesh} layers={1} frustumCulled={false} raycast={() => null}><planeGeometry args={[1, 1, 64, 1]} /><shaderMaterial args={[{ ...SPARK, uniforms }]} {...LIGHT} /></mesh>;
}
