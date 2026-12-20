import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import { TEAL, awayFrom, glow, studio } from "./shared";

// Rim, bevel and sheen of a slab, drawn from its own rounded-rectangle distance. It only adds light.
// flash turns the rim amber: the moment a person decides.
const FACE = {
  vertexShader: "varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
  fragmentShader: `uniform float hover, sweep, flash, show; uniform vec2 size; varying vec2 u;
    float box(vec2 p){ vec2 q = abs(p) - size * .5 + .17; return min(max(q.x, q.y), 0.) + length(max(q, 0.)) - .17; }
    void main(){ vec2 p = (u - .5) * (size + .02); float d = box(p), i = -d; if (i < 0.) discard;
      vec2 n = normalize(vec2(box(p + vec2(.004, 0.)) - d, box(p + vec2(0., .004)) - d) + 1e-5);
      float l = dot(n, normalize(vec2(-.6, .8))), lit = .42 + 1.25 * max(0., l) + .7 * max(0., -l);
      vec3 rim = exp(-pow((vec3(i) - vec3(.014, .021, .029)) / .009, vec3(2.)));
      vec3 bend = exp(-pow((vec3(i) - vec3(.078, .090, .104)) / .016, vec3(2.))) * .12;
      float bevel = exp(-i / .06) * .10, s = p.x * .55 + p.y - sweep;
      float sheen = (exp(-pow((s - .32) / .13, 2.)) + .5 * exp(-pow((s - .62) / .05, 2.))) * .030;
      vec3 body = mix(vec3(.004, .016, .020), vec3(.014, .045, .052), u.y);
      vec3 c = body + ((rim + bend) * lit * vec3(.85, 1., 1.05) + vec3(.35, .9, .95) * bevel * lit + sheen) * (1. + hover * .8);
      c += vec3(1., .42, .06) * (exp(-i / .035) * 2.6 + exp(-i / .16) * .5) * flash;
      gl_FragColor = vec4(c * show, 1.); }`,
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

// ---- light fibres between boxes and the core: both ends are live points. A pulse is one piece of data on its way ----------
const FIBER = {
  vertexShader: `uniform vec3 a, b, c; uniform float width; varying vec2 u;
    void main(){ u = uv; float t = uv.x, k = 1. - t;
      vec3 p = k * k * a + 2. * k * t * b + t * t * c, d = 2. * k * (b - a) + 2. * t * (c - b);
      vec4 m = viewMatrix * vec4(p, 1.); vec3 side = normalize(cross((viewMatrix * vec4(d, 0.)).xyz, m.xyz));
      gl_Position = projectionMatrix * vec4(m.xyz + side * (uv.y - .5) * width, 1.); }`,
  fragmentShader: `uniform float boost, reach, head, way; uniform vec3 tint; varying vec2 u;
    void main(){ if (u.x > reach) discard; float q = (u.y - .5) * 2., wide = sin(u.x * 3.1416) * .55 + .06, y = abs(q), s = (u.x - head) * way, on = step(-.2, head) * step(head, 1.2);
      float line = exp(-y * 4.) * .10; for (int i = 0; i < 4; i++) { float k = float(i), v = q - sin(u.x * (5. + k * 1.7) + k * 2.1) * wide; line += exp(-v * v * (i == 0 ? 500. : 1400.)) * (i == 0 ? 1.1 : .5); }
      float run = s > 0. ? exp(-s * s * 5000.) : exp(s * 9.), spark = on * run * (line * 3.2 + exp(-y * 5.) * .5);
      float ends = smoothstep(0., .04, u.x) * smoothstep(1., .96, u.x);
      gl_FragColor = vec4(tint * (line * (1. + boost) + spark) * ends, 1.); }`,
};
// from / to are world-space vectors that other objects keep moving. drive(uniforms, clock) may change head (where the pulse is), way (1 toward the end, -1 back), boost and tint.
export function LiveFiber({ from, to, lift = 0.35, back = 0.5, width = 0.16, color, drive }) {
  const uniforms = useMemo(() => ({ a: { value: new THREE.Vector3() }, b: { value: new THREE.Vector3() }, c: { value: new THREE.Vector3() }, width: { value: width }, head: { value: -9 }, way: { value: 1 }, boost: { value: 0 }, reach: { value: 1 }, tint: { value: color ? color.clone() : glow(TEAL, 1.9) } }), [width, color]);
  const mesh = useRef();
  useFrame(({ clock }, dt) => {
    const u = mesh.current.material.uniforms;
    u.a.value.copy(from); u.c.value.copy(to);
    u.b.value.copy(from).lerp(to, 0.5); u.b.value.y += lift; u.b.value.z -= back;
    drive?.(u, clock, dt);
  });
  return (
    <mesh ref={mesh} frustumCulled={false} raycast={() => null}>
      <planeGeometry args={[1, 1, 64, 1]} />
      <shaderMaterial args={[{ ...FIBER, uniforms }]} transparent depthWrite={false} blending={THREE.AdditiveBlending} side={THREE.DoubleSide} toneMapped={false} />
    </mesh>
  );
}

// ---- a stream of light along a fixed curve, made of a few strands that braid around each other ---------
const STREAM = {
  vertexShader: "varying vec2 u; varying float z; void main(){ u = uv; vec4 m = modelViewMatrix * vec4(position, 1.); z = -m.z; gl_Position = projectionMatrix * m; }",
  fragmentShader: `uniform float time, front, amber, gain; uniform vec3 tint; varying vec2 u; varying float z;
    void main(){ float s = fract(u.x * 2.5 - time), run = exp(-pow((s - .5) * 7., 2.));
      float lit = 1. - smoothstep(front - .012, front + .012, u.x), head = exp(-pow((u.x - front) * 42., 2.));
      vec3 c = tint * (.16 + lit * (.45 + run * .9)) + mix(tint, vec3(1.4, .62, .1), amber) * head * 2.4;
      gl_FragColor = vec4(c * gain * smoothstep(0., .05, u.x) * smoothstep(1., .9, u.x) * exp(-z * .012), 1.); }`,
};
export function Stream({ points, strands = 5, spread = 0.28, radius = 0.014, gain = 1, speed = 0.12, drive }) {
  const geos = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
    return Array.from({ length: strands }, (_, k) => {
      const pts = Array.from({ length: 61 }, (_, i) => {
        const t = i / 60, p = curve.getPoint(t), r = spread * (0.35 + 0.65 * Math.sin(t * Math.PI)) * (k / Math.max(1, strands - 1)), a = k * 2.4 + t * (5 + k);
        return p.add(new THREE.Vector3(0, Math.sin(a) * r, Math.cos(a) * r));
      });
      return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, radius * (k ? 0.6 : 1.5), 5);
    });
  }, [points, strands, spread, radius]);
  const uniforms = useMemo(() => ({ time: { value: 0 }, front: { value: 2 }, amber: { value: 0 }, gain: { value: gain }, tint: { value: glow(TEAL, 1.7) } }), [gain]);
  const first = useRef();
  useFrame(({ clock }, dt) => { const u = first.current.material.uniforms; u.time.value = clock.elapsedTime * speed; drive?.(u, clock, dt); });
  const mat = useMemo(() => new THREE.ShaderMaterial({ ...STREAM, uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }), [uniforms]);
  return geos.map((g, i) => <mesh key={i} ref={i ? undefined : first} geometry={g} material={mat} raycast={() => null} />);
}
