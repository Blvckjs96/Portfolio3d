import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import Halo from "./Halo";
import { Steel } from "./Core";
import { AZ, STAND, STEP, hallCube, sceneState } from "./shared";

// The place: one monumental glass rotunda at night, closed all the way round. Ten round arches of polished glass carry the vault,
// a curtain wall opens on the city, lamps in the crown throw shafts onto a dark mirror floor, the core stands in the middle.
// The building is drawn at BIG times its plan; floor, near columns and everything people touch are in plain units.
const BIG = 1.55, BAYS = 10, BAY = (Math.PI * 2) / BAYS;
const polar = (a, r, y = 0) => [Math.sin(a) * r, y, Math.cos(a) * r];
const rnd = (seed) => { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; };
const NOISE = `float hash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
  float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y); }
  float fbm(vec2 p){ return noise(p) * .55 + noise(p * 2.1 + 7.) * .3 + noise(p * 4.3 + 3.) * .15; }`;

// Blended, yet drawn with the opaque things: refracting glass only sees those.
const SEEN = { depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
const ADD = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false };
const useClock = (extra) => {
  const ref = useRef(), uniforms = useMemo(() => ({ time: { value: 0 }, ...extra }), []); // eslint-disable-line react-hooks/exhaustive-deps
  useFrame(({ clock }) => { ref.current.material.uniforms.time.value = clock.elapsedTime; });
  return [ref, uniforms];
};

// ---- the city outside: towers of soft window light, out of focus, behind the curtain wall ----------------
const OUTSIDE = {
  vertexShader: "varying vec3 w; void main(){ w = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
  fragmentShader: `uniform float time; varying vec3 w; ${NOISE}
    vec3 towers(float a, float y, float n, float top, float seed, float dim){
      float x = a / 6.28318 * n, id = mod(floor(x), n), f = fract(x), h = top * (.35 + .65 * hash(vec2(id, seed))), wide = .30 + .18 * hash(vec2(id, seed + 3.));
      float body = smoothstep(wide, wide - .05, abs(f - .5)) * smoothstep(h, h - .5, y);
      vec2 g = vec2((f - .5) * 9., y * 1.15), c = floor(g), q = fract(g) - .5; float on = step(.62, hash(c + id * 7. + seed)), lum = hash(c * 1.7 + id + seed);
      vec3 tone = mix(vec3(.30, .62, .72), vec3(.90, .92, .95), lum);
      return vec3(.010, .022, .036) * body * dim + tone * on * lum * exp(-dot(q, q) * 9.) * body * .42 * dim; }
    void main(){ float a = atan(w.x, w.z), y = max(w.y, 0.);
      vec3 c = mix(vec3(.007, .022, .031), vec3(.003, .006, .015), smoothstep(0., 26., y)) + vec3(.006, .026, .034) * exp(-y * .22);
      c += towers(a + 3.15, y, 82., 15., 5., .5); c += towers(a + 3.22, y, 54., 22., 11., .95);
      c += vec3(.010, .045, .055) * exp(-y * .5) * fbm(w.xz * .16 + vec2(time * .02, y * .6));
      gl_FragColor = vec4(c, 1.); }`,
};
function Outside() {
  const [ref, uniforms] = useClock();
  return (
    <mesh ref={ref} raycast={() => null} renderOrder={-12}>
      <cylinderGeometry args={[62, 62, 90, 64, 1, true]} />
      <shaderMaterial args={[{ ...OUTSIDE, uniforms }]} side={THREE.BackSide} depthWrite={false} />
    </mesh>
  );
}

// ---- curtain wall: mullions, transoms, a lit gallery and one tall arch of light per bay -------------------------
const WALL = {
  vertexShader: "varying vec3 w; varying float z; void main(){ w = position; vec4 m = modelViewMatrix * vec4(position, 1.); z = -m.z; gl_Position = projectionMatrix * m; }",
  fragmentShader: `uniform float time; varying vec3 w; varying float z; ${NOISE}
    float px; float line(float d, float r){ return clamp((r + px - abs(d)) / px, 0., 1.) * min(1., r * 2. / px + .25); }
    void main(){ px = length(fwidth(w)) * .6 + .0001; float a = atan(w.x, w.z) / ${BAY.toFixed(5)} + 10.5, y = w.y + 17., id = mod(floor(a), 10.), u = (fract(a) - .5) * ${(BAY * 34).toFixed(3)};
      float post = max(line(mod(u + .55, 1.1) - .55, .035), line(mod(y, 3.1) - 1.55, .03) * .8);
      vec2 p = vec2(abs(u), y); float R = 7.6, foot = 8.2, d = p.y < foot ? p.x - R : length(p - vec2(0., foot)) - R;  // the arch
      float frame = smoothstep(.62, .5, abs(d - .25)), slit = line(d + .34, .05), out_ = step(0., d);
      float floor_ = smoothstep(.55, .45, abs(y - 6.2)), strip = line(y - 5.66, .035), flow = .55 + .45 * noise(vec2(y * .35 - time * .25 + id * 9., id));
      vec3 steel = vec3(.010, .024, .031) * (.6 + .8 * noise(vec2(u * 9., y * .4)));
      vec3 c = steel + vec3(.22, .80, .84) * (slit * flow * 1.1 + strip * .45) + vec3(.012, .06, .07) * smoothstep(1.1, 0., abs(d + .34)) * flow;
      float al = clamp(.10 + post * .75 + frame * .8 + floor_ * .8 + out_ * .42 + slit + strip, 0., 1.), far = exp(-max(0., z - 30.) * .011);
      gl_FragColor = vec4(mix(vec3(.005, .016, .022), c, far), al * smoothstep(0., 1.2, y) ); }`,
};
function Wall() {
  const [ref, uniforms] = useClock();
  return (
    <mesh ref={ref} position={[0, 17, 0]} raycast={() => null} renderOrder={-10}>
      <cylinderGeometry args={[34, 34, 34, 120, 1, true]} />
      <shaderMaterial args={[{ ...WALL, uniforms }]} side={THREE.BackSide} {...SEEN} />
    </mesh>
  );
}

// ---- glass: ribs, arches, crown and the columns close to the lens ---------------------------
// Solid cast glass. It mirrors the filmed hall on its surface and bends the same picture through its body; smudges dull it, fine scratches
// catch the lamps, steel collars hold the joints and a strip of light sits in a steel channel between them.
const GLASS = {
  vertexShader: `attribute float seed; varying vec2 u0; varying vec3 n, w; varying float z, s;
    void main(){ u0 = uv; s = seed; mat4 im = modelMatrix * instanceMatrix; vec4 p = im * vec4(position, 1.); w = p.xyz; n = normalize(mat3(im) * normal); vec4 m = viewMatrix * p; z = -m.z; gl_Position = projectionMatrix * m; }`,
  fragmentShader: `uniform float time, slit, soft0, body, face, joints; uniform samplerCube env; varying vec2 u0; varying vec3 n, w; varying float z, s; ${NOISE}
    void main(){ float soft = soft0 * (1. - smoothstep(9., 17., z)); vec2 u = clamp(u0, 0., 1.); vec3 N = normalize(n), V = normalize(w - cameraPosition); float c0 = min(1., abs(dot(N, V))), f = .045 + .955 * pow(1. - c0, 5.);
      float near_ = 1. - smoothstep(14., 46., z), dirt = fbm(vec2(u.x * 26. + s * 40., u.y * 5.)), hair = noise(vec2(u.x * 60. + s * 70., u.y * 190.)) * noise(vec2(u.x * 900., u.y * 24. + s * 9.));
      vec3 M = normalize(N + (hair - .25) * .05 * near_); float lod = mix(.8 + 2.4 * dirt, 4.6, soft);
      vec3 R = textureLod(env, reflect(V, M), lod).rgb, T = textureLod(env, refract(V, M, .685), lod + 1.2).rgb;
      vec3 c = T * vec3(.46, .74, .76) * (.30 + .55 * c0) * (1. - f) + min(R, 5.) * (f * 1.5 + .05) + min(R, 3.) * smoothstep(.42, .62, hair) * .22 * near_ * (1. - soft);
      c *= .72 + .28 * smoothstep(0., .35, c0);                                                                  // glass darkens where you look along it, then flares at the edge
      float part = u.x * joints, q = abs(fract(part) - .5), collar = smoothstep(.490, .492, q) * (1. - soft);    // a steel collar at every joint
      float d = abs(fract(u.y - face + .5) - .5), run = smoothstep(.484, .478, q);
      float beam = mix(smoothstep(.030, .022, d), .30 * exp(-d * d * 420.), soft) * run, lip = smoothstep(.056, .050, d) * (1. - smoothstep(.030, .022, d)) * (1. - soft) * step(.01, slit), spill = exp(-d * 15.) * run;
      vec3 steel = vec3(.020, .030, .034) + min(R, 4.) * .55;
      c = mix(c, steel, max(collar, lip)) + (vec3(1.75, 2.5, 2.5) * beam + vec3(.03, .16, .18) * spill * (1. - collar)) * slit;
      float far = exp(-max(0., z - 22.) * .013), al = mix(body, 1., max(max(collar, beam * slit), f));
      float blur = mix(1., smoothstep(1., .30, 1. - c0), soft);                           // too close to the lens to be sharp: the silhouette dissolves
      gl_FragColor = vec4(mix(vec3(.005, .016, .022), c, far), al * blur * smoothstep(0., .004, u.x)); }`,
};
function Glass({ geometry, list, slit = 1, soft = 0, body = 0.82, order = -8, face = 0, joints = 12 }) {
  const [ref, uniforms] = useClock({ slit: { value: slit }, soft0: { value: soft }, body: { value: body }, face: { value: face }, joints: { value: joints }, env: hallCube });
  const geo = useMemo(() => {
    const g = geometry.clone(), r = rnd(31);
    g.setAttribute("seed", new THREE.InstancedBufferAttribute(new Float32Array(list.map(() => r())), 1));
    return g;
  }, [geometry, list]);
  useLayoutEffect(() => {
    const o = new THREE.Object3D();
    list.forEach(({ a = 0, p = [0, 0, 0], k = [1, 1, 1], tilt = 0 }, i) => { o.position.set(...p); o.rotation.set(0, a, tilt, "YXZ"); o.scale.set(...k); o.updateMatrix(); ref.current.setMatrixAt(i, o.matrix); });
    ref.current.instanceMatrix.needsUpdate = true;
  }, [list, ref]);
  return (
    <instancedMesh ref={ref} args={[geo, undefined, list.length]} frustumCulled={false} raycast={() => null} renderOrder={order}>
      <shaderMaterial args={[{ ...GLASS, uniforms }]} {...SEEN} depthWrite={!soft} />
    </instancedMesh>
  );
}
// a rib in its own plane (z outward), springing from the floor, bellying out, closing toward the crown
const RIB = [[21.5, -0.3], [24.2, 6], [24.4, 12], [21.4, 18.5], [14.6, 23.6], [5.6, 26.2]];
const tube = (points, radius, seg, sides = 10) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), seg, radius, sides);
function Vault() {
  const { main, thin, weave, crown, hoop, inner, lists } = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3(RIB.map(([r, y]) => new THREE.Vector3(0, y, r)));
    const at = (t, turn) => { const p = curve.getPoint(t); return new THREE.Vector3(Math.sin(turn) * p.z, p.y, Math.cos(turn) * p.z); };
    const ribs = Array.from({ length: BAYS }, (_, i) => ({ a: (i + 0.5) * BAY }));
    // great round arches, one in the axis of every chapter, nested in depth
    const round = (R, y, radius) => tube(Array.from({ length: 40 }, (_, i) => { const q = -0.62 + (i / 39) * (Math.PI + 1.24); return new THREE.Vector3(Math.cos(q) * R, y + Math.sin(q) * R, 0); }), radius, 150, 12);
    const on = (r) => ribs.map((_, i) => ({ a: i * BAY, p: polar(i * BAY, r) }));
    const arc = (r, y, R) => tube(Array.from({ length: 81 }, (_, i) => new THREE.Vector3(...polar((Math.PI * 2 * i) / 80, r, y))), R, 200, 8);
    return {
      main: tube(Array.from({ length: 12 }, (_, i) => at(i / 11, 0)), 0.46, 72, 14), thin: tube(Array.from({ length: 12 }, (_, i) => at(i / 11, 0)), 0.13, 64, 8),
      hoop: round(7.9, 5.4, 0.4), inner: round(6.5, 5.0, 0.15),
      weave: [1, -1].map((d) => tube(Array.from({ length: 14 }, (_, i) => at(0.34 + (i / 13) * 0.66, d * BAY * 2 * (i / 13))), 0.07, 48, 6)),
      crown: [arc(24.3, 13.2, 0.2), arc(17.2, 21.9, 0.16), arc(5.6, 26.2, 0.3)],
      lists: { ribs, hoops: on(25.5), far: on(29.5), thin: ribs.flatMap(({ a }) => [{ a: a - 0.052, k: [0.985, 1, 0.985] }, { a: a + 0.052, k: [0.985, 1, 0.985] }]), one: [{}] },
    };
  }, []);
  return (
    <>
      {weave.map((g, i) => <Glass key={i} geometry={g} list={lists.ribs} slit={0} body={0.7} order={-9} />)}
      {crown.map((g, i) => <Glass key={i} geometry={g} list={lists.one} slit={0.55} order={-9} />)}
      <Glass geometry={thin} list={lists.thin} slit={0} body={0.75} />
      <Glass geometry={inner} list={lists.far} slit={1.1} face={0.8} body={0.8} order={-8} />
      <Glass geometry={hoop} list={lists.hoops} slit={1.25} face={0.8} body={0.92} order={-7} />
      <Glass geometry={main} list={lists.ribs} slit={0} body={0.9} order={-7} />
    </>
  );
}

// Columns of the inner ring, between the lens and the hall: far too close to be in focus. They stand at the edge of a frame
// or on the way between two, and sweep past while the camera travels. [chapter, across the frame (-1 … 1), metres of depth from the lens, lean, width]
const NEAR = [[0, 1.02, 7, -0.1, 0.5], [1, -1.05, 6.4, 0.1, 0.5], [2, 1.04, 7, -0.1, 0.5], [3, 1.03, 6.6, 0.08, 0.45], [4, -1.06, 6.4, 0.1, 0.5]];
function Columns({ isMobile }) {
  const geometry = useMemo(() => tube([[0.5, 0, 0], [0.1, 4, 0], [0, 8, 0], [0.4, 14, 0], [1.4, 22, 0]].map((p) => new THREE.Vector3(...p)), 0.62, 60, 20), []);
  const { list, feet } = useMemo(() => {
    const half = isMobile ? 0.2405 : 0.551, stands = STAND[isMobile ? "mobile" : "desktop"], up = new THREE.Vector3(0, 1, 0), list = [];
    NEAR.forEach(([c, x, d, tilt, s]) => {
      const { cam, look } = stands[c], p = new THREE.Vector3(cam[0], 0, cam[2]), fwd = new THREE.Vector3(look[0], 0, look[2]).sub(p).normalize(), side = fwd.clone().cross(up);
      p.addScaledVector(fwd, d).addScaledVector(side, x * half * d).applyAxisAngle(up, AZ[c]); list.push({ a: AZ[c], p: [p.x, 0, p.z], tilt, k: [x > 0 ? s : -s, 1, s] });
    });
    AZ.forEach((az, c) => c < 4 && [0.4, 0.62].forEach((f, n) => list.push({ a: az + f * STEP, p: polar(az + f * STEP, 22.5 + n), tilt: n ? -0.08 : 0.1, k: [n ? 0.75 : -0.75, 1, 0.75] })));
    return { list, feet: list.map(({ p, k }) => ({ p, k: Math.abs(k[0]) })) };
  }, [isMobile]);
  return (
    <>
      <Glass geometry={geometry} list={list} slit={0.14} soft={1} body={0.72} order={-2} />
      {feet.map(({ p, k }, i) => <mesh key={i} position={[p[0], 0.22, p[2]]} scale={[k, 1, k]} raycast={() => null}><cylinderGeometry args={[1.0, 1.15, 0.44, 40]} /><Steel color="#5d6f78" roughness={0.75} /></mesh>)}
    </>
  );
}

// ---- shafts of light from lamps in the vault -------------------------------------------------------------------------
const SHAFT = {
  vertexShader: `attribute float seed; varying vec2 u0; varying vec3 n, e; varying float s; void main(){ u0 = uv; s = seed; mat4 im = modelViewMatrix * instanceMatrix; vec4 m = im * vec4(position, 1.); n = normalize(mat3(im) * normal); e = normalize(-m.xyz); gl_Position = projectionMatrix * m; }`,
  fragmentShader: `uniform float time; varying vec2 u0; varying vec3 n, e; varying float s; ${NOISE}
    void main(){ float y = clamp(u0.y, 0., 1.), core = pow(min(1., abs(dot(normalize(n), normalize(e)))), 2.6), dust = .55 + .45 * fbm(vec2(u0.x * 14. + s * 20., y * 5. + time * .05));
      gl_FragColor = vec4(vec3(.20, .58, .64) * core * dust * (y * y * .24 + .004) * smoothstep(0., .25, y) * smoothstep(1., .985, y), 1.); }`,
};
const LAMPS = (() => { // position, lean, and where the light meets the floor
  const r = rnd(12), list = [];
  for (let i = 0; i < 5; i++) { list.push([(i + 0.5) * STEP + 0.12, 12.5 + r(), 19.6, 0.16]); list.push([i * STEP + 0.34, 7.2 + r(), 21.6, 0.1]); }
  return list.map(([a, d, y, lean]) => { const p = polar(a, d, y), out = [Math.sin(a), Math.cos(a)], L = 24, hit = y * Math.tan(lean); return { p, rot: [lean * out[1], 0, -lean * out[0]], pool: [(p[0] - out[0] * hit) * BIG, (p[2] - out[1] * hit) * BIG, 1 + (y / L) * 2.1], L }; });
})();
function Shafts() {
  const [ref, uniforms] = useClock(), cans = useRef(), bulbs = useRef();
  const geo = useMemo(() => {
    const r = rnd(4), geo = new THREE.CylinderGeometry(0.3, 2.3, 24, 40, 1, true).translate(0, -12, 0);
    geo.setAttribute("seed", new THREE.InstancedBufferAttribute(new Float32Array(LAMPS.map(() => r())), 1));
    return geo;
  }, []);
  useLayoutEffect(() => {
    const o = new THREE.Object3D();
    LAMPS.forEach(({ p, rot }, i) => { o.position.set(...p); o.rotation.set(...rot); o.updateMatrix(); [ref, cans, bulbs].forEach((m) => { m.current.setMatrixAt(i, o.matrix); m.current.instanceMatrix.needsUpdate = true; }); });
  }, [ref]);
  return (
    <>
      <instancedMesh ref={ref} args={[geo, undefined, LAMPS.length]} frustumCulled={false} raycast={() => null} renderOrder={-4}><shaderMaterial args={[{ ...SHAFT, uniforms }]} {...ADD} side={THREE.DoubleSide} /></instancedMesh>
      <instancedMesh ref={cans} args={[undefined, undefined, LAMPS.length]} frustumCulled={false} raycast={() => null}><cylinderGeometry args={[0.34, 0.46, 1.1, 28]} /><Steel color="#3c474d" roughness={0.8} /></instancedMesh>
      <instancedMesh ref={bulbs} args={[undefined, undefined, LAMPS.length]} frustumCulled={false} raycast={() => null}><sphereGeometry args={[0.36, 20, 12]} /><meshBasicMaterial color={[5, 7, 7]} toneMapped={false} /></instancedMesh>
      {LAMPS.map(({ p }, i) => <Halo key={i} color="#c8fbff" size={1.7} opacity={0.5} position={[p[0], p[1] - 0.6, p[2]]} />)}
    </>
  );
}

// ---- air: low mist that thickens with depth ------------------------------------------------------------------------------
const MIST = {
  vertexShader: "varying vec2 u0; void main(){ u0 = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
  fragmentShader: `uniform float time, gain, seed; varying vec2 u0; ${NOISE}
    void main(){ vec2 u = clamp(u0, 0., 1.), p = vec2(u.x * 26., u.y * 2.2); float f = fbm(p + seed + vec2(time * .04, fbm(p * .7 - time * .03) * 1.6));
      gl_FragColor = vec4(vec3(.10, .36, .40) * f * f * (exp(-u.y * 4.5) + .9 * exp(-u.y * 16.)) * gain * smoothstep(1., .6, u.y), 1.); }`,
};
function Mist({ R, h, gain }) {
  const [ref, uniforms] = useClock({ gain: { value: gain }, seed: { value: R } });
  return (
    <mesh ref={ref} position={[0, h / 2 - 0.1, 0]} raycast={() => null} renderOrder={-5}>
      <cylinderGeometry args={[R, R, h, 64, 1, true]} />
      <shaderMaterial args={[{ ...MIST, uniforms }]} side={THREE.BackSide} {...ADD} />
    </mesh>
  );
}

// ---- broken glass adrift: some around him, some right in front of each chapter's lens --------------------
const SHARD = {
  vertexShader: `attribute vec3 bary; varying vec3 b, n, w; void main(){ b = bary; mat4 im = modelMatrix * instanceMatrix; vec4 p = im * vec4(position, 1.); w = p.xyz; n = normalize(mat3(im) * normal); gl_Position = projectionMatrix * viewMatrix * p; }`,
  fragmentShader: `uniform samplerCube env; varying vec3 b, n, w; void main(){ vec3 N = normalize(n), V = normalize(w - cameraPosition); if (dot(N, V) > 0.) N = -N; float f = .05 + .95 * pow(1. - min(1., -dot(N, V)), 5.);
      vec3 q = fwidth(b), k = smoothstep(q * .4, q * 2.2, b); float edge = 1. - min(k.x, min(k.y, k.z));
      vec3 T = vec3(textureLod(env, refract(V, N, .68), 1.5).r, textureLod(env, refract(V, N, .66), 1.5).g, textureLod(env, refract(V, N, .64), 1.5).b), R = min(textureLod(env, reflect(V, N), .6).rgb, 5.);
      gl_FragColor = vec4(T * vec3(.62, .86, .88) + R * (f * 1.4 + .06 + edge * .16), .55 + .45 * max(f, edge * .6)); }`,
};
function Shards() {
  const ref = useRef(), uniforms = useMemo(() => ({ env: hallCube }), []);
  const items = useMemo(() => {
    const r = rnd(23), list = [];
    AZ.forEach((az) => [[-8.5, 10.4, 5], [8.2, 11.2, 4], [7.6, 2.6, 8], [-2.4, 12.6, 0]].forEach(([x, y, d]) => { x += r() - 0.5; y += r() - 0.5; list.push({ p: new THREE.Vector3(Math.cos(az) * x + Math.sin(az) * d, y, -Math.sin(az) * x + Math.cos(az) * d), s: 0.22 + r() * 0.34, v: r() }); }));
    for (let i = 0; i < 14; i++) list.push({ p: new THREE.Vector3(...polar(r() * 6.28, 24 + r() * 8, 8 + r() * 14)), s: 0.3 + r() * 0.8, v: r() });
    return list;
  }, []);
  const geo = useMemo(() => {
    const g = new THREE.OctahedronGeometry(1, 0), p = g.attributes.position, r = rnd(5), seen = {};
    for (let i = 0; i < p.count; i++) { // the same corner moves the same way in every facet: a splinter, not a diamond
      const k = `${p.getX(i).toFixed(1)},${p.getY(i).toFixed(1)},${p.getZ(i).toFixed(1)}`, j = (seen[k] ??= [r() - 0.5, r() - 0.5, r() - 0.5]);
      p.setXYZ(i, p.getX(i) * 0.5 + j[0] * 0.5, p.getY(i) * 1.2 + j[1] * 0.7, p.getZ(i) * 0.14 + j[2] * 0.1);
    }
    g.setAttribute("bary", new THREE.BufferAttribute(new Float32Array(p.count * 3).map((_, i) => (i % 9 % 4 === 0 ? 1 : 0)), 3));
    g.computeVertexNormals();
    return g;
  }, []);
  const o = useMemo(() => new THREE.Object3D(), []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    items.forEach(({ p, s, v }, i) => {
      o.position.copy(p); o.position.y += Math.sin(t * 0.3 + v * 20) * 0.2; o.scale.setScalar(s);
      o.rotation.set(v * 9 + t * 0.06, v * 17 + t * 0.09 * (v - 0.5), v * 5); o.updateMatrix(); ref.current.setMatrixAt(i, o.matrix);
    });
    ref.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[geo, undefined, items.length]} frustumCulled={false} raycast={() => null}>
      <shaderMaterial args={[{ ...SHARD, uniforms }]} transparent depthWrite={false} side={THREE.DoubleSide} />
    </instancedMesh>
  );
}

// ---- floor ----------------
// polished stone: it mirrors the hall, joints run through it, and two rings of light are let into it. It is worn where people walk and dusty where they do not
const WET = {
  uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, time: { value: 0 }, mirror: { value: 1 }, energy: { value: 0 }, pool: { value: LAMPS.map(({ pool }) => new THREE.Vector3(...pool)) } },
  vertexShader: "uniform mat4 textureMatrix; varying vec4 q; varying vec3 w; varying vec2 l; void main(){ q = textureMatrix * vec4(position, 1.); vec4 m = modelMatrix * vec4(position, 1.); w = m.xyz; l = position.xy; gl_Position = projectionMatrix * viewMatrix * m; }",
  fragmentShader: `uniform sampler2D tDiffuse; uniform float time, mirror, energy; uniform vec3 pool[${LAMPS.length}]; varying vec4 q; varying vec3 w; varying vec2 l; ${NOISE}
    float line(float d, float r){ float p = fwidth(d) + .0001; return clamp((r + p - abs(d)) / p, 0., 1.) * min(1., r * 2. / p); }
    void main(){ vec2 p = q.xy / q.w, wave = (vec2(noise(w.xz * 1.7 + time * .12), noise(w.zx * 1.3 - time * .1)) - .5);
      float r = length(l), a = atan(l.x, -l.y), ring = floor(r / 3.4), cut = 6.2832 / (12. + ring * 4.), seam = max(line(mod(r, 3.4) - 1.7, .02), line((mod(a + ring * .13, cut) - cut * .5) * r, .02) * step(2., r));
      float up = normalize(cameraPosition - w).y, wet = .72 + .28 * smoothstep(.3, .65, noise(w.xz * .45)), hair = smoothstep(.80, .95, noise(vec2(dot(w.xz, vec2(.8, .6)) * 34., dot(w.xz, vec2(-.6, .8)) * .9))) * smoothstep(.35, .7, noise(w.xz * .3 + 5.)), gloss = mix(.80, .24, smoothstep(.08, .55, up)) * wet * (1. - hair * .35) * (1. - seam * .5), sum = 0.; vec3 c = vec3(0.);
      if (mirror > .5) for (int i = 0; i < 9; i++) { float k = float(i) + hash(gl_FragCoord.xy), g = exp(-k * .34); c += min(texture2D(tDiffuse, p + wave * .0013 + vec2(0., k * .0062)).rgb, 2.) * g; sum += g; }
      float inlay = line(r - 10.2, .045) * smoothstep(.2, .3, abs(fract(a * 2.865) - .5)) + line(r - 18.4, .03), glow = exp(-abs(r - 4.6) * 1.1) * (.10 + energy * .5) + exp(-abs(r - 10.2) * 2.6) * .12 + exp(-abs(r - 18.4) * 1.6) * .08;
      vec3 stone = vec3(.0030, .0082, .0112) * (.6 + fbm(w.xz * .5)) * (1. - seam * .7);
      float lit = 0.; for (int i = 0; i < ${LAMPS.length}; i++) lit += smoothstep(1., .25, length(w.xz - pool[i].xy) / (pool[i].z * 1.55)); lit *= .6 + .6 * fbm(w.xz * 1.4);
      stone += vec3(.016, .046, .050) * lit * (1. + hair * 1.5);
      gl_FragColor = vec4(stone + vec3(.16, .72, .78) * inlay * .75 + vec3(.04, .24, .27) * glow + (sum > 0. ? c / sum : vec3(0.)) * gloss, 1.); }`,
};
function Floor({ mirror, isMobile }) {
  const glass = useMemo(() => {
    const size = isMobile ? 384 : 896, r = new Reflector(new THREE.CircleGeometry(70, 96), { textureWidth: size, textureHeight: size, multisample: 0, clipBias: 0.003, shader: WET }), draw = r.onBeforeRender;
    r.raycast = () => null;
    // refraction draws the scene a second time in the same frame; one reflection serves both
    r.onBeforeRender = (...a) => { if (r.userData.fresh || !r.material.uniforms.mirror.value) return; r.userData.fresh = true; draw.apply(r, a); };
    return r;
  }, [isMobile]);
  useEffect(() => () => { glass.dispose(); glass.geometry.dispose(); }, [glass]);
  useFrame(({ clock }) => { glass.userData.fresh = false; const u = glass.material.uniforms; u.time.value = clock.elapsedTime; u.mirror.value = mirror ? 1 : 0; u.energy.value = sceneState.energy; });
  return <primitive object={glass} name="floor" rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} />;
}

export default function Hall({ mirror, isMobile }) {
  return (
    <group>
      <group scale={BIG}>
        <Outside />
        <Wall />
        <Vault />
        <Shafts />
        <Mist R={30} h={9} gain={0.17} />
        <Mist R={23} h={4.5} gain={0.2} />
        <Mist R={8} h={2.2} gain={0.22} />
      </group>
      <Shards />
      <Columns isMobile={isMobile} />
      <Floor mirror={mirror} isMobile={isMobile} />
    </group>
  );
}
