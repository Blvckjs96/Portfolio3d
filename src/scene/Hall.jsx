import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import Halo from "./Halo";
import { AZ, TEAL, sceneState } from "./shared";

// The place: one monumental glass rotunda at night. Curved ribs carry the vault, a curtain wall opens on the city,
// light falls in shafts from the crown onto a wet floor. Cameras only ever stand in the first 140 degrees, so the
// building is raised on the opposite side (ARC) and each chapter looks into another bay of it.
const ARC = [Math.PI - 1.1, 4.7];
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
      float x = a * n, id = floor(x), f = fract(x), h = top * (.35 + .65 * hash(vec2(id, seed))), wide = .30 + .18 * hash(vec2(id, seed + 3.));
      float body = smoothstep(wide, wide - .05, abs(f - .5)) * smoothstep(h, h - .5, y);
      vec2 g = vec2((f - .5) * 9., y * 1.15), c = floor(g), q = fract(g) - .5; float on = step(.62, hash(c + id * 7. + seed)), lum = hash(c * 1.7 + id + seed);
      vec3 tone = mix(vec3(.20, .62, .72), vec3(.62, .82, .95), lum);
      return vec3(.010, .022, .036) * body * dim + tone * on * lum * exp(-dot(q, q) * 9.) * body * .42 * dim; }
    void main(){ float a = atan(w.x, w.z), y = w.y;
      vec3 c = mix(vec3(.012, .050, .066), vec3(.006, .011, .026), smoothstep(0., 26., y)) + vec3(.010, .05, .065) * exp(-y * .22);
      c += towers(a, y, 13., 15., 5., .5); c += towers(a + .07, y, 8.5, 22., 11., .95);
      c += vec3(.015, .08, .10) * exp(-y * .5) * fbm(vec2(a * 9. + time * .02, y * .6));
      gl_FragColor = vec4(c, 1.); }`,
};
function Outside() {
  const [ref, uniforms] = useClock();
  return (
    <mesh ref={ref} position={[0, 0, 0]} raycast={() => null} renderOrder={-12}>
      <cylinderGeometry args={[62, 62, 90, 64, 1, true]} />
      <shaderMaterial args={[{ ...OUTSIDE, uniforms }]} side={THREE.BackSide} depthWrite={false} />
    </mesh>
  );
}

// ---- curtain wall: mullions, transoms, a lit gallery and one tall arch of light per bay -------------------------
const BAYS = 8;
const WALL = {
  vertexShader: "varying vec3 w; varying float z; void main(){ w = position; vec4 m = modelViewMatrix * vec4(position, 1.); z = -m.z; gl_Position = projectionMatrix * m; }",
  fragmentShader: `uniform float time; varying vec3 w; varying float z; ${NOISE}
    float line(float d, float r){ float p = fwidth(d) + .0001; return clamp((r + p - abs(d)) / p, 0., 1.) * min(1., r * 2. / p + .25); }
    void main(){ float a = atan(w.x, w.z); a = mod(a - ${ARC[0].toFixed(4)} + 6.2832, 6.2832); float y = w.y + 17., b = a / ${(ARC[1] / BAYS).toFixed(5)}, id = floor(b), u = (fract(b) - .5) * ${((ARC[1] / BAYS) * 34).toFixed(3)};
      float post = max(line(mod(u + .55, 1.1) - .55, .035), line(mod(y, 3.1) - 1.55, .03) * .8);
      vec2 p = vec2(abs(u), y); float R = 7.6, foot = 8.2, d = p.y < foot ? p.x - R : length(p - vec2(0., foot)) - R;  // the arch
      float frame = smoothstep(.62, .5, abs(d - .25)), slit = line(d + .34, .05), out_ = step(0., d);
      float floor_ = smoothstep(.55, .45, abs(y - 6.2)), strip = line(y - 5.66, .035), flow = .55 + .45 * noise(vec2(y * .35 - time * .25 + id * 9., id));
      vec3 steel = vec3(.010, .024, .031) * (.6 + .8 * noise(vec2(u * 9., y * .4)));
      vec3 c = steel + vec3(.22, .80, .84) * (slit * flow * 1.1 + strip * .45) + vec3(.012, .06, .07) * smoothstep(1.1, 0., abs(d + .34)) * flow;
      float al = clamp(.10 + post * .75 + frame * .8 + floor_ * .8 + out_ * .42 + slit + strip, 0., 1.), far = exp(-max(0., z - 22.) * .016);
      gl_FragColor = vec4(mix(vec3(.008, .030, .042), c, far), al * smoothstep(0., 1.2, y) ); }`,
};
function Wall() {
  const [ref, uniforms] = useClock();
  return (
    <mesh ref={ref} position={[0, 17, 0]} raycast={() => null} renderOrder={-10}>
      <cylinderGeometry args={[34, 34, 34, 96, 1, true, ARC[0], ARC[1]]} />
      <shaderMaterial args={[{ ...WALL, uniforms }]} side={THREE.BackSide} {...SEEN} />
    </mesh>
  );
}

// ---- curved glass: one shader for ribs, lattice, crown and the columns close to the lens ---------------------------
// Dark glass that catches long soft highlights, bright where it turns away, with a slit of light let into its inner face.
const GLASS = {
  vertexShader: `attribute float seed; varying vec2 u0; varying vec3 n, e, r0; varying float z, s;
    void main(){ u0 = uv; s = seed; mat4 im = modelViewMatrix * instanceMatrix; vec4 m = im * vec4(position, 1.); n = normalize(mat3(im) * normal); e = normalize(-m.xyz); r0 = reflect(-e, n); z = -m.z; gl_Position = projectionMatrix * m; }`,
  fragmentShader: `uniform float time, slit, soft, body, face; varying vec2 u0; varying vec3 n, e, r0; varying float z, s; ${NOISE}
    void main(){ vec2 u = clamp(u0, 0., 1.); vec3 N = normalize(n), R = normalize(r0); float f = 1. - min(1., abs(dot(N, normalize(e))));
      float streak = pow(max(0., sin(R.x * 5. + u.x * 7. + s * 6.)), 14.) * .9 + pow(max(0., sin(R.y * 4. - R.x * 2. + u.x * 13.)), 22.) * .5;
      vec3 c = vec3(.006, .018, .024) + vec3(.16, .55, .62) * pow(f, 3.2) * .50 + vec3(.34, .72, .80) * streak * (.16 + .30 * f) * (.5 + .5 * noise(vec2(u.x * 14., s * 9.)));
      float w = abs(fract(u.y - face + .5) - .5), run = smoothstep(.36, .46, noise(vec2(u.x * 9. + s * 31., s * 7.))), puls = .72 + .28 * sin(u.x * 10. - time * .7 + s * 20.);
      float beam = mix(smoothstep(.034, .022, w), .34 * exp(-w * w * 500.), soft) * run, spill = exp(-w * 16.) * run;
      c += (vec3(1.9, 2.6, 2.6) * beam + vec3(.03, .17, .19) * spill) * puls * slit;
      float far = exp(-max(0., z - 14.) * .022), al = mix(body, 1., max(beam * slit, pow(f, 2.)));
      float blur = mix(1., smoothstep(1., .30, f), soft);                           // close to the lens the silhouette dissolves
      gl_FragColor = vec4(mix(vec3(.008, .032, .042), c, far), al * blur * smoothstep(0., .012, u.x)); }`,
};
function Glass({ geometry, list, slit = 1, soft = 0, body = 0.82, order = -8, face = 0 }) {
  const [ref, uniforms] = useClock({ slit: { value: slit }, soft: { value: soft }, body: { value: body }, face: { value: face } });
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
    const step = ARC[1] / BAYS, ribs = Array.from({ length: BAYS + 1 }, (_, i) => ({ a: ARC[0] + i * step }));
    // great round arches, one in the axis of every chapter, nested in depth
    const round = (R, y, radius) => tube(Array.from({ length: 40 }, (_, i) => { const q = -0.62 + (i / 39) * (Math.PI + 1.24); return new THREE.Vector3(Math.cos(q) * R, y + Math.sin(q) * R, 0); }), radius, 150, 12);
    const bays = Array.from({ length: 7 }, (_, i) => Math.PI + (i - 1) * 0.62), on = (r, turn = 0) => bays.map((a) => ({ a: a + turn, p: polar(a + turn, r) }));
    const arc = (r, y, R) => tube(Array.from({ length: 40 }, (_, i) => new THREE.Vector3(...polar(ARC[0] + (ARC[1] * i) / 39, r, y))), R, 200, 8);
    return {
      main: tube(Array.from({ length: 12 }, (_, i) => at(i / 11, 0)), 0.46, 72, 14), thin: tube(Array.from({ length: 12 }, (_, i) => at(i / 11, 0)), 0.13, 64, 8),
      hoop: round(7.9, 5.4, 0.4), inner: round(6.5, 5.0, 0.15),
      weave: [1, -1].map((d) => tube(Array.from({ length: 14 }, (_, i) => at(0.34 + (i / 13) * 0.66, d * step * 2.2 * (i / 13))), 0.07, 48, 6)),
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

// Frosted columns between the lens and the hall. They stand at the edge of every frame and sweep past while the camera travels.
const NEAR = [
  // chapter, across, toward the lens, lean, thickness
  [0, -5.6, 5.2, 0.16, 0.9], [0, 6.2, 4.2, -0.2, 0.75], [0.42, 1.4, 14.6, 0.1, 0.9], [0.62, -1.2, 13.2, -0.12, 0.6], [1, -5.2, 9.4, 0.14, 0.8], [1, 5.6, 8.6, -0.16, 0.8], [1.5, 0.6, 14.6, -0.12, 0.9],
  [2, -5.8, 6.0, 0.15, 0.7], [2, 7.4, 5.6, -0.1, 0.8], [2.5, 0.8, 14.8, 0.1, 0.9], [3, 9.6, 8.6, -0.18, 0.9], [3.45, 1.0, 14.6, -0.1, 0.9], [4, 8.6, 7.4, -0.16, 0.8],
];
function Columns({ isMobile }) {
  const geometry = useMemo(() => tube([[0.9, -1, 0], [0.1, 3, 0], [0, 7, 0], [0.5, 12, 0], [1.9, 18, 0]].map((p) => new THREE.Vector3(...p)), 0.62, 60, 18), []);
  const list = useMemo(() => NEAR.map(([c, x, d, tilt, s]) => {
    const i = Math.floor(c), az = AZ[i] + ((AZ[i + 1] ?? AZ[i]) - AZ[i]) * (c - i), across = isMobile && c % 1 === 0 ? x * 0.62 : x;
    return { a: az, p: [Math.cos(az) * across + Math.sin(az) * d, 0, -Math.sin(az) * across + Math.cos(az) * d], tilt, k: [x > 0 ? s : -s, 1, s] };
  }), [isMobile]);
  return <Glass geometry={geometry} list={list} slit={0.6} soft={1} body={0.5} order={-2} />;
}

// ---- shafts of light from lamps in the vault -------------------------------------------------------------------------
const SHAFT = {
  vertexShader: `attribute float seed; varying vec2 u0; varying vec3 n, e; varying float s; void main(){ u0 = uv; s = seed; mat4 im = modelViewMatrix * instanceMatrix; vec4 m = im * vec4(position, 1.); n = normalize(mat3(im) * normal); e = normalize(-m.xyz); gl_Position = projectionMatrix * m; }`,
  fragmentShader: `uniform float time; varying vec2 u0; varying vec3 n, e; varying float s; ${NOISE}
    void main(){ float y = clamp(u0.y, 0., 1.), core = pow(min(1., abs(dot(normalize(n), normalize(e)))), 2.6), dust = .55 + .45 * fbm(vec2(u0.x * 14. + s * 20., y * 5. + time * .05));
      gl_FragColor = vec4(vec3(.20, .58, .64) * core * dust * (y * y * .24 + .004) * smoothstep(0., .25, y) * smoothstep(1., .985, y), 1.); }`,
};
function Shafts() {
  const [ref, uniforms] = useClock();
  const { geo, lamps } = useMemo(() => {
    const r = rnd(12), n = 9, L = 24, geo = new THREE.CylinderGeometry(0.3, 2.3, L, 40, 1, true).translate(0, -L / 2, 0);
    geo.setAttribute("seed", new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: n }, r)), 1));
    return { geo, lamps: Array.from({ length: n }, (_, i) => ({ p: polar(ARC[0] + 0.5 + ((i + r() * 0.5) / n) * (ARC[1] - 0.7), 13 + r() * 6, 19.5 + r() * 2.5), lean: [(r() - 0.5) * 0.7, (r() - 0.5) * 0.7] })) };
  }, []);
  useLayoutEffect(() => {
    const o = new THREE.Object3D();
    lamps.forEach(({ p, lean }, i) => { o.position.set(...p); o.rotation.set(lean[0], 0, lean[1]); o.updateMatrix(); ref.current.setMatrixAt(i, o.matrix); });
    ref.current.instanceMatrix.needsUpdate = true;
  }, [lamps, ref]);
  return (
    <>
      <instancedMesh ref={ref} args={[geo, undefined, lamps.length]} frustumCulled={false} raycast={() => null} renderOrder={-4}><shaderMaterial args={[{ ...SHAFT, uniforms }]} {...ADD} side={THREE.DoubleSide} /></instancedMesh>
      {lamps.map(({ p }, i) => <Halo key={i} color="#c8fbff" size={2.1} opacity={0.75} position={p} />)}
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
  vertexShader: `attribute vec3 bary; varying vec3 b, n, e; void main(){ b = bary; mat4 im = modelViewMatrix * instanceMatrix; vec4 m = im * vec4(position, 1.); n = normalize(mat3(im) * normal); e = normalize(-m.xyz); gl_Position = projectionMatrix * m; }`,
  fragmentShader: `varying vec3 b, n, e; void main(){ vec3 w = fwidth(b), k = smoothstep(vec3(0.), w * 1.6, max(b, 0.)); float line = 1. - min(k.x, min(k.y, k.z)), f = 1. - min(1., abs(dot(normalize(n), normalize(e))));
      float glint = smoothstep(.93, 1., dot(reflect(-normalize(e), normalize(n)), normalize(vec3(-.4, .8, .45))));
      gl_FragColor = vec4(vec3(.35, .85, .92) * (line * .13 + f * f * .22 + .014) + vec3(.9, 1., 1.) * glint * .35, 1.); }`,
};
function Shards() {
  const ref = useRef();
  const items = useMemo(() => {
    const r = rnd(23), list = [];
    AZ.forEach((az, c) => { // foreground, at the edges of the frame
      [[1, -1], [1, 1]].forEach(([sx, sy], k) => {
        const d = c ? 10.5 : 8.5, x = sx * (3.7 + r() * 1.1), y = (c ? 5.2 : 4.6) + sy * (2.3 + r() * 0.8);
        if ((c || k) && !(c === 4 && sx > 0)) list.push({ p: new THREE.Vector3(Math.cos(az) * x + Math.sin(az) * d, y, -Math.sin(az) * x + Math.cos(az) * d), s: 0.32 + r() * 0.35, v: r() });
      });
    });
    for (let i = 0; i < 16; i++) list.push({ p: new THREE.Vector3(...polar(Math.PI - 0.7 + r() * 3.9, 14 + r() * 8, 0.8 + r() * 13)), s: 0.25 + r() * 0.8, v: r() });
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
<shaderMaterial args={[SHARD]} transparent depthWrite={false} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} />
    </instancedMesh>
  );
}

// ---- floor: dark wet glass. It mirrors the hall and him; slow rings of light leave his feet ----------------
const RINGS = {
  vertexShader: "varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
  fragmentShader: `uniform float time, boost; uniform vec3 tint; varying vec2 p; ${NOISE}
    void main(){ float r = length(p), a = atan(p.y, p.x), w = noise(vec2(a * 2., r * .6 - time * .2)) * .5;
      float l = pow(.5 + .5 * sin((r + w) * 5.2 - time * 1.1), 26.) + .4 * pow(.5 + .5 * sin((r - w) * 11. - time * .7), 30.);
      gl_FragColor = vec4(tint * l * exp(-r * .42) * (.55 + noise(vec2(a * 3. + time * .1, 1.))) * (1. + boost), 1.); }`,
};
export function Rings({ position, size = 9, gain = 1 }) {
  const ref = useRef();
  const uniforms = useMemo(() => ({ time: { value: 0 }, boost: { value: 0 }, tint: { value: new THREE.Color(TEAL).multiplyScalar(gain) } }), [gain]);
  useFrame(({ clock }) => { const u = ref.current.material.uniforms; u.time.value = clock.elapsedTime; u.boost.value = sceneState.flash; });
  return (
    <mesh ref={ref} position={position} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
      <circleGeometry args={[size, 48]} />
      <shaderMaterial args={[{ ...RINGS, uniforms }]} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
    </mesh>
  );
}

// polished stone: it mirrors the hall, joints run through it, and two rings of light are let into it
const WET = {
  uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, time: { value: 0 }, mirror: { value: 1 } },
  vertexShader: "uniform mat4 textureMatrix; varying vec4 q; varying vec3 w; varying vec2 l; void main(){ q = textureMatrix * vec4(position, 1.); vec4 m = modelMatrix * vec4(position, 1.); w = m.xyz; l = position.xy; gl_Position = projectionMatrix * viewMatrix * m; }",
  fragmentShader: `uniform sampler2D tDiffuse; uniform float time, mirror; varying vec4 q; varying vec3 w; varying vec2 l; ${NOISE}
    float line(float d, float r){ float p = fwidth(d) + .0001; return clamp((r + p - abs(d)) / p, 0., 1.) * min(1., r * 2. / p); }
    void main(){ vec2 p = q.xy / q.w, wave = (vec2(noise(w.xz * 1.7 + time * .12), noise(w.zx * 1.3 - time * .1)) - .5);
      float r = length(l), a = atan(l.x, -l.y), ring = floor(r / 3.4), cut = 6.2832 / (12. + ring * 4.), seam = max(line(mod(r, 3.4) - 1.7, .02), line((mod(a + ring * .13, cut) - cut * .5) * r, .02) * step(2., r));
      float up = normalize(cameraPosition - w).y, wet = .72 + .28 * smoothstep(.3, .65, noise(w.xz * .45)), gloss = mix(.82, .26, smoothstep(.08, .55, up)) * wet * (1. - seam * .5), sum = 0.; vec3 c = vec3(0.);
      if (mirror > .5) for (int i = 0; i < 9; i++) { float k = float(i) + hash(gl_FragCoord.xy), g = exp(-k * .34); c += min(texture2D(tDiffuse, p + wave * .007 + vec2(0., k * .0062)).rgb, 2.) * g; sum += g; }
      float inlay = line(r - 10.2, .045) * smoothstep(.2, .3, abs(fract(a * 2.865) - .5)) + line(r - 18.4, .07), glow = exp(-abs(r - 10.2) * 2.6) * .12 + exp(-abs(r - 18.4) * 1.6) * .16;
      vec3 stone = vec3(.0030, .0082, .0112) * (.6 + fbm(w.xz * .5)) * (1. - seam * .7);
      gl_FragColor = vec4(stone + vec3(.16, .72, .78) * inlay * .75 + vec3(.04, .24, .27) * glow + (sum > 0. ? c / sum : vec3(0.)) * gloss, 1.); }`,
};
function Floor({ mirror, isMobile }) {
  const glass = useMemo(() => {
    const size = isMobile ? 384 : 896, r = new Reflector(new THREE.CircleGeometry(46, 64), { textureWidth: size, textureHeight: size, multisample: 0, clipBias: 0.003, shader: WET }), draw = r.onBeforeRender;
    r.raycast = () => null;
    // refraction draws the scene a second time in the same frame; one reflection serves both
    r.onBeforeRender = (...a) => { if (r.userData.fresh || !r.material.uniforms.mirror.value) return; r.userData.fresh = true; draw.apply(r, a); };
    return r;
  }, [isMobile]);
  useEffect(() => () => { glass.dispose(); glass.geometry.dispose(); }, [glass]);
  useFrame(({ clock }) => { glass.userData.fresh = false; const u = glass.material.uniforms; u.time.value = clock.elapsedTime; u.mirror.value = mirror ? 1 : 0; });
  return <primitive object={glass} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} />;
}

export default function Hall({ mirror, isMobile }) {
  return (
    <group>
      <Outside />
      <Wall />
      <Vault />
      <Shafts />
      <Mist R={30} h={9} gain={0.34} />
      <Mist R={19} h={4.5} gain={0.34} />
      <Shards />
      <Columns isMobile={isMobile} />
      <Floor mirror={mirror} isMobile={isMobile} />
      <Rings position={[0, 0.02, 0]} gain={0.3} size={6} />
    </group>
  );
}
