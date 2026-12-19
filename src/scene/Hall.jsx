import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import Halo from "./Halo";
import { Stream } from "./Glass";
import { AZ, TEAL, sceneState, studio } from "./shared";

// The place. A round hall of frosted glass around Jason: cameras only ever stand in the first 140 degrees,
// so everything built here sits in the opposite half and each chapter looks into a different part of it.
const polar = (a, r, y = 0) => [Math.sin(a) * r, y, Math.cos(a) * r];
const rnd = (seed) => { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; };
const NOISE = `float hash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
  float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y); }
  float fbm(vec2 p){ return noise(p) * .55 + noise(p * 2.1 + 7.) * .3 + noise(p * 4.3 + 3.) * .15; }`;

// Blended, yet drawn with the opaque things: refracting glass only sees those.
const SEEN = { depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor };

// ---- frosted slabs: lit edges, light pooling inside, mist swallowing them with distance -----------------
const FIN = {
  vertexShader: `attribute float seed; varying vec2 u0; varying vec3 n, e; varying float z, s, side;
    void main(){ u0 = uv; s = seed; side = abs(normal.x); mat4 im = modelViewMatrix * instanceMatrix; vec4 m = im * vec4(position, 1.);
      n = normalize(mat3(im) * (normal / vec3(dot(instanceMatrix[0], instanceMatrix[0]), dot(instanceMatrix[1], instanceMatrix[1]), dot(instanceMatrix[2], instanceMatrix[2])))); e = normalize(-m.xyz); z = -m.z; gl_Position = projectionMatrix * m; }`,
  fragmentShader: `uniform float time; varying vec2 u0; varying vec3 n, e; varying float z, s, side; ${NOISE}
    void main(){ vec2 u = clamp(u0, 0., 1.); /* multisampling reads past the edge, where exp() explodes */ float f = 1. - min(1., abs(dot(normalize(n), normalize(e)))); f *= f;
      float edge = exp(-min(u.x, 1. - u.x) * 34.) + .7 * exp(-(1. - u.y) * 60.);
      float frost = fbm(vec2(u.x * 3. + s * 9., u.y * 7. + s * 31.)), h = (u.y - .28 - .25 * sin(time * .17 + s * 20.)) * 3., pool = exp(-h * h);
      vec3 c = vec3(.005, .018, .026) * (.5 + frost) + vec3(.03, .17, .20) * pool * frost * .4 + vec3(.30, .78, .84) * (edge * .20 + side * .12) * (.12 + pool * .8) + vec3(.06, .20, .25) * f * .3;
      float far = exp(-max(0., z - 12.) * .026);
      gl_FragColor = vec4(c * far, (.34 + frost * .2 + edge * .25) * mix(.55, 1., far) * smoothstep(0., .03, u.y)); }`,
};
function Fins() {
  const ref = useRef();
  const { count, matrices, seeds } = useMemo(() => {
    const r = rnd(7), list = [];
    [[13.5, 9, 1.5, 11], [19, 14, 2.1, 17], [27, 20, 3.0, 25], [37, 24, 4.2, 33]].forEach(([R, n, w, h], layer) => {
      for (let i = 0; i < n; i++) {
        const a = Math.PI - 0.62 + ((i + 0.2 + r() * 0.6) / n) * 3.75;
        if (AZ.some((az) => { const [cx, , cz] = polar(az, 17), [x, , z] = polar(a, R); return Math.hypot(x - cx, z - cz) < 13; })) continue; // never in front of a lens
        if (layer < 2 && GATES.some(([g, , rad]) => Math.abs(g - a) < (rad + w * 0.4) / R)) continue;
        const o = new THREE.Object3D(), hh = h * (0.6 + r() * 0.65);
        o.position.set(...polar(a, R + r() * 2.5, hh / 2 - 0.1)); o.rotation.y = a + (r() - 0.5) * 1.0; o.scale.set(w * (0.6 + r() * 0.8), hh, 0.16 + r() * 0.2); o.updateMatrix();
        list.push(o.matrix);
      }
    });
    list.sort((a, b) => Math.hypot(b.elements[12], b.elements[14]) - Math.hypot(a.elements[12], a.elements[14]));
    return { count: list.length, matrices: list, seeds: new Float32Array(list.map(() => r())) };
  }, []);
  useEffect(() => { matrices.forEach((m, i) => ref.current.setMatrixAt(i, m)); ref.current.instanceMatrix.needsUpdate = true; }, [matrices]);
  const uniforms = useMemo(() => ({ time: { value: 0 } }), []);
  useFrame(({ clock }) => { ref.current.material.uniforms.time.value = clock.elapsedTime; });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]} frustumCulled={false} raycast={() => null} renderOrder={-6}>
      <boxGeometry args={[1, 1, 1]}><instancedBufferAttribute attach="attributes-seed" args={[seeds, 1]} /></boxGeometry>
      <shaderMaterial args={[{ ...FIN, uniforms }]} {...SEEN} />
    </instancedMesh>
  );
}

// ---- round gates: nested rings receding into the mist, one teal line of light in each -------------------
const GATES = [[Math.PI + 0.2, 20, 7.2], [Math.PI + 1.3, 21, 8.4], [Math.PI + 2.35, 20, 7.6]]; // bearing, distance, radius
function Gates() {
  const profile = useMemo(() => new THREE.TorusGeometry(1, 0.055, 10, 120), []);
  const line = useMemo(() => new THREE.TorusGeometry(0.945, 0.0035, 6, 160), []);
  return GATES.map(([a, R, rad], g) => (
    <group key={g} position={polar(a, R, rad * 0.8)} rotation={[0, a, 0]}>
      {[0, 1, 2, 3].map((k) => (
        <group key={k} position={[0, k * 0.25, k * 4.2]} scale={[rad * (1 - k * 0.1), rad * (1 - k * 0.1), rad * (1.2 - k * 0.1)]}>
          <mesh geometry={profile}><meshStandardMaterial color="#16252d" metalness={0.9} roughness={0.28} envMap={studio()} envMapIntensity={0.6 - k * 0.1} /></mesh>
          <mesh geometry={line} position={[0, 0, -0.045]}><meshBasicMaterial color={new THREE.Color(TEAL).multiplyScalar(0.62 - k * 0.13)} toneMapped={false} /></mesh>
        </group>
      ))}
      <Halo color="#35bfc9" size={rad * 2.6} opacity={0.2} position={[0, 0, 15]} />
    </group>
  ));
}

// ---- air: drifting sheets of mist between the glass layers, and the far end of the hall ------------------
const MIST = {
  vertexShader: "varying vec2 u0; void main(){ u0 = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
  fragmentShader: `uniform float time, gain, far; varying vec2 u0; ${NOISE}
    void main(){ vec2 u = clamp(u0, 0., 1.); vec2 p = vec2(u.x * 16., u.y * 3.); float f = fbm(p + vec2(time * .05, fbm(p * .7 - time * .03) * 1.6));
      float low = exp(-u.y * 3.2) + 1.6 * exp(-u.y * 14.), shaft = pow(noise(vec2(u.x * 60. + f, 2.)), 3.) * smoothstep(1., .1, u.y);
      vec3 c = mix(vec3(.03, .16, .19), vec3(.05, .09, .19), smoothstep(.35, .75, noise(vec2(u.x * 5., 9.)))) * (f * f * 2.2 * (low + .12)) + vec3(.10, .34, .38) * shaft * far * .5 * (f + .3);
      gl_FragColor = vec4(c * gain * smoothstep(1., .7, u.y), 1.); }`,
};
function Mist({ R, h, gain, far = 0 }) {
  const ref = useRef();
  const uniforms = useMemo(() => ({ time: { value: R }, gain: { value: gain }, far: { value: far } }), [R, gain, far]);
  useFrame(({ clock }) => { ref.current.material.uniforms.time.value = R + clock.elapsedTime; });
  return (
    <mesh ref={ref} position={[0, h / 2 - 0.3, 0]} raycast={() => null} renderOrder={far ? -9 : -5}>
      <cylinderGeometry args={[R, R, h, 64, 1, true]} />
      <shaderMaterial args={[{ ...MIST, uniforms }]} side={THREE.BackSide} depthWrite={false} blending={THREE.AdditiveBlending} />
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
      [[-1, -1], [1, -1], [1, 1]].forEach(([sx, sy], k) => {
        const d = c ? 10.5 : 8.5, x = sx * (3.7 + r() * 1.1), y = (c ? 5.2 : 4.6) + sy * (2.3 + r() * 0.8);
        if ((c || k) && !(c === 4 && sx > 0)) list.push({ p: new THREE.Vector3(Math.cos(az) * x + Math.sin(az) * d, y, -Math.sin(az) * x + Math.cos(az) * d), s: 0.32 + r() * 0.35, v: r() });
      });
    });
    for (let i = 0; i < 22; i++) list.push({ p: new THREE.Vector3(...polar(Math.PI - 0.7 + r() * 3.9, 14 + r() * 8, 0.8 + r() * 13)), s: 0.25 + r() * 0.8, v: r() });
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

const WET = {
  uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, time: { value: 0 }, mirror: { value: 1 } },
  vertexShader: "uniform mat4 textureMatrix; varying vec4 q; varying vec3 w; void main(){ q = textureMatrix * vec4(position, 1.); vec4 m = modelMatrix * vec4(position, 1.); w = m.xyz; gl_Position = projectionMatrix * viewMatrix * m; }",
  fragmentShader: `uniform sampler2D tDiffuse; uniform float time, mirror; varying vec4 q; varying vec3 w; ${NOISE}
    void main(){ vec2 p = q.xy / q.w, wave = (vec2(noise(w.xz * 1.7 + time * .12), noise(w.zx * 1.3 - time * .1)) - .5);
      float up = normalize(cameraPosition - w).y, gloss = mix(.75, .16, smoothstep(.08, .55, up)), sum = 0.; vec3 c = vec3(0.);
      if (mirror > .5) for (int i = 0; i < 9; i++) { float k = float(i) + hash(gl_FragCoord.xy), g = exp(-k * .28); c += min(texture2D(tDiffuse, p + wave * .009 + vec2(0., k * .0075)).rgb, 2.) * g; sum += g; }
      gl_FragColor = vec4(vec3(.0022, .0062, .0090) * (.6 + fbm(w.xz * .5)) + (sum > 0. ? c / sum : vec3(0.)) * gloss, 1.); }`,
};
function Floor({ mirror, isMobile }) {
  const glass = useMemo(() => {
    const size = isMobile ? 384 : 768, r = new Reflector(new THREE.CircleGeometry(46, 64), { textureWidth: size, textureHeight: size, multisample: 0, clipBias: 0.003, shader: WET }), draw = r.onBeforeRender;
    r.raycast = () => null;
    // refraction draws the scene a second time in the same frame; one reflection serves both
    r.onBeforeRender = (...a) => { if (r.userData.fresh || !r.material.uniforms.mirror.value) return; r.userData.fresh = true; draw.apply(r, a); };
    return r;
  }, [isMobile]);
  useEffect(() => () => { glass.dispose(); glass.geometry.dispose(); }, [glass]);
  useFrame(({ clock }) => { glass.userData.fresh = false; const u = glass.material.uniforms; u.time.value = clock.elapsedTime; u.mirror.value = mirror ? 1 : 0; });
  return <primitive object={glass} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} />;
}

const STREAMS = [
  { points: [polar(2.5, 17, 1), polar(2.95, 15, 3.4), polar(3.4, 18, 7), polar(3.9, 21, 4), polar(4.4, 17, 7.5), polar(4.9, 18, 3), polar(5.5, 16, 6), polar(6.1, 18, 2)], strands: 5, spread: 1.2, radius: 0.022, gain: 0.42 },
  { points: [polar(2.4, 30, 14), polar(3.0, 27, 9), polar(3.6, 30, 13), polar(4.2, 26, 16), polar(4.9, 29, 9), polar(5.6, 26, 13), polar(6.2, 30, 8)], strands: 4, spread: 2.2, radius: 0.035, gain: 0.3 },
];

export default function Hall({ mirror, isMobile }) {
  return (
    <group>
      <Mist R={46} h={44} gain={0.42} far={1} />
      <Fins />
      <Gates />
      <Mist R={23} h={17} gain={0.22} />
      {STREAMS.map((s, i) => <Stream key={i} {...s} speed={0.05 + i * 0.02} />)}
      <Shards />
      <Floor mirror={mirror} isMobile={isMobile} />
      <Rings position={[0, 0.02, 0]} gain={0.55} />
    </group>
  );
}
