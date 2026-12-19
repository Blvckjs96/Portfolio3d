import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import Halo from "./Halo";
import { CORE, TEAL, TEAL_GLOW, clamp01, hallCube, sceneState, smooth, wear } from "./shared";

// The core: blown glass, not a cut stone. Five great bands wrap it and the glass swells out between them in lobes; deep inside hangs a hollow
// bubble with a light at its centre. Every pixel is ray traced: the ray bends into the glass, by a different angle for each colour, meets the
// light, the far wall and its bands, and leaves towards the hall, which is what you see in it.
const SIZE = 1.9, WAVES = 6;
const BANDS = [[0.12, 0.90, 0.42], [0.90, 0.10, 0.42], [-0.52, 0.42, 0.74], [0.58, 0.62, -0.53]].map((n) => new THREE.Vector3(...n).normalize());
const smin = (x, y, k) => { const h = Math.max(k - Math.abs(x - y), 0) / k; return Math.min(x, y) - h * h * k * 0.25; };
const step = (a, b, x) => smooth(clamp01((x - a) / (b - a)));
const swell = (u) => { let m = 1, rib = 0; for (const n of BANDS) { const d = Math.abs(u.dot(n)); m = smin(m, d, 0.14); rib = Math.max(rib, 1 - step(0.12, 0.17, d)); } const lobe = 1 + 0.30 * (1 - Math.exp(-Math.max(m, 0) * 4.5)); return lobe + (1.13 - lobe) * rib; };
const blown = () => { const g = new THREE.IcosahedronGeometry(1, 40), p = g.attributes.position, u = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { u.fromBufferAttribute(p, i).normalize(); u.multiplyScalar(swell(u)); p.setXYZ(i, u.x, u.y, u.z); } return g; };
const CRYSTAL = {
  vertexShader: "varying vec3 p, eye; void main(){ p = position; eye = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
  fragmentShader: `uniform vec3 band[${BANDS.length}]; uniform samplerCube env; uniform float energy; uniform mat4 modelMatrix; varying vec3 p, eye;
    float smin(float x, float y, float k){ float h = max(k - abs(x - y), 0.) / k; return min(x, y) - h * h * k * .25; }
    float swell(vec3 u){ float m = 1., rib = 0.; for (int i = 0; i < ${BANDS.length}; i++) { float d = abs(dot(u, band[i])); m = smin(m, d, .14); rib = max(rib, 1. - smoothstep(.12, .17, d)); } return mix(1. + .30 * (1. - exp(-max(m, 0.) * 4.5)), 1.13, rib); }
    float trim(vec3 u){ float k = 0.; for (int i = 0; i < ${BANDS.length}; i++) { float d = abs(dot(u, band[i])); k = max(k, smoothstep(.112, .118, d) * (1. - smoothstep(.134, .140, d))); } return k; }
    float F(vec3 q){ return length(q) - swell(normalize(q)); }
    vec3 N(vec3 q){ const vec2 e = vec2(1., -1.) * .022; return normalize(e.xyy * F(q + e.xyy) + e.yyx * F(q + e.yyx) + e.yxy * F(q + e.yxy) + e.xxx * F(q + e.xxx)); }
    // the hall, plus the lamps above it, which are too small to survive the filming
    vec3 hall(vec3 d, float lod){ vec3 w = normalize(mat3(modelMatrix) * d), c = min(textureLod(env, w, lod).rgb, vec3(5.)); c *= .42 + 2.6 * dot(c, vec3(.3, .5, .2));
      float a = atan(w.x, w.z), soft = .02 + lod * .02; vec2 g = vec2(abs(fract(a * .7958 + .1) - .5), w.y);
      return c + vec3(.92, 1., .98) * (smoothstep(.12 + soft, .12 - soft, g.x) * smoothstep(.60 - soft, .60 + soft, g.y) * smoothstep(.86 + soft, .86 - soft, g.y) * 2.6 + smoothstep(soft, 0., abs(g.y + .18)) * .9 + smoothstep(.2 + soft, .2 - soft, g.x) * smoothstep(.10 + soft, .10 - soft, abs(g.y + .62)) * 1.1) + vec3(.02, .05, .055); }
    float fres(float c){ return .045 + .955 * pow(1. - clamp(c, 0., 1.), 5.); }
    vec3 heart(vec3 o, vec3 d, float t){ float s = clamp(-dot(o, d), 0., t), q = length(o + d * s), wall = smoothstep(.44, .425, q);
      vec3 c = vec3(.9, 1., 1.) * exp(-q * q * 300.) * (7. + 8. * energy) + vec3(.22, .95, .92) * exp(-q * 8.) * (1.0 + .9 * energy);
      return c + wall * (vec3(.10, .52, .52) * (.10 + pow(q / .44, 8.) * 1.7)) * (.7 + energy); }
    vec3 inside(vec3 o, vec3 d, vec3 sight){ vec3 sum = heart(o, normalize(mix(sight, d, .12)), 4.); float left = 1.;   // the light sits where the eye expects it, whatever the wall in front does
      for (int b = 0; b < 2; b++) {
        float k = dot(o, d), R = 1.1, t = 0.; vec3 u;
        for (int j = 0; j < 2; j++) { t = -k + sqrt(max(k * k - dot(o, o) + R * R, 0.)); u = normalize(o + d * t); R = swell(u); }
        vec3 n = N(u * R); left *= .97;
        vec3 r = reflect(d, -n); float m = trim(u) * smoothstep(.16, .04, length(fwidth(u)));
        sum += left * m * hall(r, 2.) * .8; left *= 1. - m;                                           // the far side of the bands, seen through the glass
        vec3 e = refract(d, -n, 1.52); float f = dot(e, e) > 0. ? fres(dot(e, n)) : 1.;
        if (f < 1.) sum += left * (1. - f) * hall(e, b == 0 ? clamp(log2(length(fwidth(e)) * 90. + 1.), .5, 5.) : 3.5);
        left *= f; o = u * R * .995; d = r; if (left < .03) break;
      } return sum + left * hall(d, 4.); }
    void main(){ vec3 u = normalize(p), o = u * swell(u), d = normalize(o - eye), n = N(o); n = normalize(n - d * max(dot(n, d) + .02, 0.)); float f = fres(-dot(d, n)); vec3 c = vec3(0.);
      for (int i = 0; i < ${WAVES}; i++) { float x = float(i) / ${WAVES - 1}.; vec3 s = inside(o, refract(d, n, 1. / mix(1.45, 1.60, x)), d), w = max(vec3(1. - abs(x - .0) * 2.2, 1. - abs(x - .5) * 2.2, 1. - abs(x - 1.) * 2.2), 0.); c += s * w; }
      c /= vec3(1.68, 2.36, 1.68);
      c = c * (1. - f) + hall(reflect(d, n), 0.) * f * 1.4;
      float m = trim(u); c = mix(c, hall(reflect(d, n), 1.5) * vec3(.86, .93, .95) + .012, m);       // steel edging the bands
      gl_FragColor = vec4(c, 1.); }`,
};
const STAR = { vertexShader: "varying vec2 q; void main(){ q = position.xy; vec4 c = modelViewMatrix * vec4(0., 0., 0., 1.); c.xyz *= 1. - 2.6 / length(c.xyz); c.xy += position.xy * 3.2; gl_Position = projectionMatrix * c; }",
  fragmentShader: "varying vec2 q; uniform float energy, time; void main(){ float r = length(q), a = atan(q.y, q.x), fall = smoothstep(1., 0., r); float ray = pow(abs(cos(a * 3. + .4)), 90.) + .6 * pow(abs(cos(a * 5. - .7)), 140.) + .35 * pow(abs(sin(a * 9. + sin(time * .4))), 60.); float k = ray * exp(-r * 5.5) * .9 + exp(-r * r * 160.) * 2. + exp(-r * 6.) * .22; gl_FragColor = vec4(mix(vec3(.25, .95, .95), vec3(1.), exp(-r * 8.)) * k * fall * (.7 + energy * .5), 1.); }" };
// what the glass throws on the steel under it: rings of light, split into colours at the rim
const CAUSTIC = { vertexShader: "varying vec2 q; void main(){ q = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
  fragmentShader: "varying vec2 q; uniform float energy, time; float ring(float r){ float a = atan(q.y, q.x), w = r + sin(a * 3. + time * .3) * .035 + sin(a * 5. - time * .2) * .02; return pow(.5 + .5 * cos(w * 15. - time * (.5 + energy * 2.)), 14.) * smoothstep(2., .3, r); } void main(){ float r = length(q); vec3 c = vec3(ring(r * .985), ring(r), ring(r * 1.02)) * vec3(.55, 1., 1.); gl_FragColor = vec4(c * (.5 + energy) + vec3(.3, 1., .97) * exp(-r * 2.2) * (.5 + energy), 1.); }" };

const HALL = { hall: true };
export const Steel = ({ color = "#dfe6ea", roughness = 0.2, ...rest }) => <meshStandardMaterial color={color} metalness={1} roughness={roughness} roughnessMap={wear()} envMapIntensity={2.3} userData={HALL} {...rest} />;

// a flat band with eased edges, turned on a lathe
const band = (R, w, d, e = 0.018) => new THREE.LatheGeometry([[-d, -w + e], [-d + e, -w], [d - e, -w], [d, -w + e], [d, w - e], [d - e, w], [-d + e, w], [-d, w - e], [-d, -w + e]].map(([x, y]) => new THREE.Vector2(R + x, y)), 160);

// turned steel steps with light let into the joints; also carries the globe
const STEPS = [[3.3, 0], [3.3, 0.14], [3.24, 0.2], [2.94, 0.22], [2.92, 0.27], [2.92, 0.42], [2.86, 0.48], [2.48, 0.5], [2.46, 0.55], [2.46, 0.72], [2.4, 0.78], [2.04, 0.8], [2.02, 0.84], [2.02, 0.94], [1.97, 0.99], [1.2, 0.94], [0, 0.9]];
const GROOVES = [[3.06, 0.212, 0.014], [2.64, 0.492, 0.016], [2.2, 0.792, 0.02]];
export function Pedestal({ scale = 1, ...rest }) {
  const body = useMemo(() => new THREE.LatheGeometry(STEPS.map((p) => new THREE.Vector2(...p)), 128), []);
  return (
    <group scale={scale} {...rest}>
      <mesh geometry={body} raycast={() => null}><Steel color="#66757d" roughness={0.34} /></mesh>
      {GROOVES.map(([R, y, w]) => <mesh key={R} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}><torusGeometry args={[R, w, 8, 160]} /><meshBasicMaterial color={TEAL_GLOW} toneMapped={false} /></mesh>)}
    </group>
  );
}

const ADD = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false };
export default function Core() {
  const stone = useRef(), a = useRef(), b = useRef(), lamp = useRef(), aura = useRef(), m = useMemo(() => ({ e: 0, turn: 0 }), []);
  const u = useMemo(() => ({ band: { value: BANDS }, env: hallCube, energy: { value: 0 }, time: { value: 0 } }), []);
  const { glass, outer, inner } = useMemo(() => ({ glass: blown(), outer: band(1.66, 0.05, 0.04, 0.014), inner: band(1.47, 0.04, 0.03, 0.012) }), []);
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime; m.e = THREE.MathUtils.damp(m.e, sceneState.energy, 5, dt); m.turn += dt * (0.1 + m.e * 0.3);
    stone.current.rotation.set(0.3, m.turn, 0.12); u.energy.value = m.e; u.time.value = t;
    a.current.rotation.x = t * 0.17 + 0.9; b.current.rotation.z = t * 0.05;
    lamp.current.intensity = 70 + m.e * 130; aura.current.material.opacity = 0.10 + m.e * 0.16;
  });
  return (
    <group>
      <Pedestal />
      <mesh position={[0, 1.0, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}><circleGeometry args={[1.97, 96]} /><shaderMaterial args={[{ ...CAUSTIC, uniforms: u }]} {...ADD} /></mesh>
      <group position={CORE} scale={SIZE}>
        <mesh ref={stone} geometry={glass} raycast={() => null} renderOrder={1}><shaderMaterial args={[{ ...CRYSTAL, uniforms: u }]} toneMapped={false} /></mesh>
        <mesh raycast={() => null} renderOrder={3} frustumCulled={false}><planeGeometry args={[2, 2]} /><shaderMaterial args={[{ ...STAR, uniforms: u }]} {...ADD} /></mesh>
        <pointLight ref={lamp} color="#8ff3f5" intensity={70} decay={2} distance={22} />
        <group ref={(g) => { aura.current = g?.children[0] ?? null; }}><Halo color={TEAL} size={5.2} opacity={0.14} /></group>
        {/* the orbits: the outer ring stands on the base, the inner one turns on two pins in it */}
        <group rotation={[Math.PI / 2, 0, 0.55]} ref={b}>
          <mesh geometry={outer} raycast={() => null}><Steel /></mesh>
          <group ref={a}>
            {[0, Math.PI].map((r) => <mesh key={r} rotation={[0, r, Math.PI / 2]} position={[r ? -1.565 : 1.565, 0, 0]} raycast={() => null}><cylinderGeometry args={[0.022, 0.022, 0.2, 20]} /><Steel /></mesh>)}
            <mesh geometry={inner} raycast={() => null}><Steel /></mesh>
          </group>
        </group>
      </group>
      <mesh position={[0, 1.22, 0]} raycast={() => null}><cylinderGeometry args={[0.16, 0.34, 0.62, 48]} /><Steel color="#8c9ba3" /></mesh>
    </group>
  );
}
