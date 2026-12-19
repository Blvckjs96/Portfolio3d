import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { RoundedBox, Sparkles } from "@react-three/drei";
import * as THREE from "three";
import Halo from "./Halo";
import Jason from "./Jason";
import { NODES, iconSvg } from "../lib/icons";
import { TEAL, TEAL_GLOW, glow, sceneState, useLabel } from "./shared";

// Same scene on both, framed for each: he stands in the middle, one column of glass on either side.
const DESKTOP = {
  jason: { position: [1.95, -3.75, -0.4], rotationY: -0.3, scale: 4.25 },
  core: { position: [-0.82, 0.62, -0.8], scale: 0.56 },
  panels: [[-0.75, 3.4, -0.6], [3.95, 3.55, -1.2], [-0.72, -0.85, 0], [3.7, -0.55, 0.2]],
  panelScale: 0.78,
};
const MOBILE = {
  jason: { position: [1.5, -3.3, -0.4], rotationY: -0.2, scale: 5.2 },
  core: { position: [-1.3, 2.18, -0.8], scale: 0.62 },
  panels: [[-1.2, 5.0, -0.6], [3.94, 5.1, -1.2], [-0.94, -0.46, 0], [3.5, -0.4, 0.2]],
  panelScale: 0.92,
};
const PANELS = [
  { kind: "code", label: "CODE", rotY: 0.22, seed: 0, anchor: [0, -0.62] },
  { kind: "database", label: "DATABASE", rotY: -0.22, seed: 1.3, anchor: [-0.5, -0.62] },
  { kind: "chat", label: "CHAT / CRM", rotY: 0.22, seed: 2.6, anchor: [0, 0.62] },
  { kind: "security", label: "SECURITY", rotY: -0.22, seed: 3.9, anchor: [-0.4, 0.62] },
];

// Studio light for glass and chrome: soft bands only, so nothing recognisable is ever reflected.
function useStudio() {
  const tex = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 512; c.height = 256;
    const g = c.getContext("2d"), sky = g.createLinearGradient(0, 0, 0, 256);
    [[0, "#f4feff"], [0.2, "#a9eef2"], [0.4, "#1f7f89"], [0.52, "#0a1c22"], [0.7, "#2b2560"], [1, "#0b1a20"]].forEach(([o, col]) => sky.addColorStop(o, col));
    g.fillStyle = sky; g.fillRect(0, 0, 512, 256);
    [[120, 70, 110, "rgba(255,255,255,0.75)"], [390, 150, 120, "rgba(139,124,255,0.5)"], [250, 190, 110, "rgba(51,194,204,0.45)"]].forEach(([x, y, r, col]) => {
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, col); gr.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = gr; g.fillRect(0, 0, 512, 256);
    });
    const t = new THREE.CanvasTexture(c);
    t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  useEffect(() => () => tex.dispose(), [tex]);
  return tex;
}

// ---- AI core: polished chrome in a thin glass shell whose rim splits into colour ------------------
const SHELL = {
  vertexShader: "varying vec3 n, e; void main(){ vec4 m = modelViewMatrix * vec4(position, 1.); n = normalize(normalMatrix * normal); e = normalize(-m.xyz); gl_Position = projectionMatrix * m; }",
  // red, green and blue leave the rim at slightly different angles
  fragmentShader: `uniform float flash; varying vec3 n, e;
    void main(){ float f = 1. - abs(dot(normalize(n), normalize(e)));
      vec3 band = exp(-pow((vec3(f) - vec3(.60, .70, .80)) / .075, vec3(2.)));
      float lit = .45 + .75 * max(0., dot(normalize(n), normalize(vec3(-.5, .75, .4))));
      gl_FragColor = vec4((band * vec3(1., .85, 1.15) * 1.1 + vec3(.5, .95, 1.) * pow(f, 5.) * 1.2) * lit * (1. + flash * 1.6), 1.); }`,
};
function Core({ position, scale, studio }) {
  const group = useRef(), shell = useRef(), ring1 = useRef(), ring2 = useRef();
  const uniforms = useMemo(() => ({ flash: { value: 0 } }), []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime, a = sceneState.approve;
    group.current.position.y = position[1] + Math.sin(t * 0.8) * 0.05;
    ring1.current.rotation.set(1.2, 0.25 + Math.sin(t * 0.3) * 0.2, t * 0.35);
    ring2.current.rotation.set(1.0 + Math.sin(t * 0.22) * 0.25, -0.75, t * 0.28);
    // answers the approval with light, not with a second colour
    shell.current.material.uniforms.flash.value = a > 0.55 ? Math.sin(Math.min(1, (a - 0.55) / 0.45) * Math.PI) : 0;
  });
  return (
    <group ref={group} position={position} scale={scale}>
      <Halo color={TEAL} size={4.4} opacity={0.5} position={[0, 0, -0.6]} />
      <mesh>
        <sphereGeometry args={[0.72, 64, 64]} />
        <meshPhysicalMaterial color="#ffffff" metalness={1} roughness={0.06} envMap={studio} envMapIntensity={2.1} iridescence={0.8} iridescenceIOR={1.5} iridescenceThicknessRange={[260, 620]} />
      </mesh>
      <mesh ref={shell}>
        <sphereGeometry args={[0.92, 64, 64]} />
        <shaderMaterial args={[{ ...SHELL, uniforms }]} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>
      {[[ring1, 1.06, 0.016], [ring2, 1.17, 0.011]].map(([r, R, w], i) => (
        <mesh key={i} ref={r}>
          <torusGeometry args={[R, w, 12, 160]} />
          <meshStandardMaterial color="#ffffff" metalness={1} roughness={0.12} envMap={studio} envMapIntensity={2.4} emissive={TEAL} emissiveIntensity={0.55} />
        </mesh>
      ))}
    </group>
  );
}

// ---- approval clock: he nods, the light in his hand flares, the fibres and the core answer ---------
function ApproveDriver() {
  useFrame((_, dt) => {
    const a = sceneState.approve;
    if (a >= 0) sceneState.approve = a + dt / 1.8 > 1 ? -1 : a + dt / 1.8;
  });
  return null;
}

// ---- light fibres: both ends are live points, so they swing with the hands and the panels ----------
const FIBER = {
  vertexShader: `uniform vec3 a, b, c; varying vec2 u;
    void main(){ u = uv; float t = uv.x, k = 1. - t;
      vec3 p = k * k * a + 2. * k * t * b + t * t * c, d = 2. * k * (b - a) + 2. * t * (c - b);
      vec4 m = modelViewMatrix * vec4(p, 1.); vec3 side = normalize(cross((modelViewMatrix * vec4(d, 0.)).xyz, m.xyz));
      gl_Position = projectionMatrix * vec4(m.xyz + side * (uv.y - .5) * .16, 1.); }`,
  fragmentShader: `uniform float time, boost; uniform vec3 tint; varying vec2 u;
    void main(){ float y = abs(u.y - .5) * 2., s = fract(u.x * 1.5 - time);
      float line = exp(-y * y * 260.) * .75 + exp(-y * 7.) * .12, spark = exp(-pow((s - .5) * 16., 2.)) * exp(-y * y * 45.) * 1.7;
      float ends = smoothstep(0., .04, u.x) * smoothstep(1., .96, u.x);
      gl_FragColor = vec4(tint * (line + spark) * ends * (1. + boost), 1.); }`,
};
function LiveFiber({ from, to, lift = 0.35, phase = 0 }) {
  const uniforms = useMemo(() => ({ a: { value: new THREE.Vector3() }, b: { value: new THREE.Vector3() }, c: { value: new THREE.Vector3() }, time: { value: 0 }, boost: { value: 0 }, tint: { value: glow(TEAL, 1.9) } }), []);
  const mesh = useRef();
  useFrame(({ clock }) => {
    const u = mesh.current.material.uniforms;
    u.a.value.copy(from); u.c.value.copy(to);
    u.b.value.copy(from).lerp(to, 0.5); u.b.value.y += lift; u.b.value.z -= 0.5;
    u.time.value = clock.elapsedTime * 0.22 + phase;
    u.boost.value = sceneState.approve >= 0 ? Math.sin(sceneState.approve * Math.PI) * 1.4 : 0;
  });
  return (
    <mesh ref={mesh} frustumCulled={false} raycast={() => null}>
      <planeGeometry args={[1, 1, 64, 1]} />
      <shaderMaterial args={[{ ...FIBER, uniforms }]} transparent depthWrite={false} blending={THREE.AdditiveBlending} side={THREE.DoubleSide} toneMapped={false} />
    </mesh>
  );
}

// ---- floating liquid-glass module panels -----------------------------------------------------------
function useIconTexture(kind) {
  return useMemo(() => {
    const tex = new THREE.Texture();
    tex.colorSpace = THREE.SRGBColorSpace;
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = c.height = 256;
      c.getContext("2d").drawImage(img, 0, 0, 256, 256);
      tex.image = c; tex.needsUpdate = true;
    };
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(iconSvg(NODES[kind], "#aef6fb", 256, 1.5));
    return tex;
  }, [kind]);
}

// Rim, bevel and sheen of the slab, drawn from its own rounded-rectangle distance. It only adds light.
const FACE = {
  vertexShader: "varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
  fragmentShader: `uniform float hover, sweep; varying vec2 u;
    float box(vec2 p){ vec2 q = abs(p) - vec2(.9, .625) + .17; return min(max(q.x, q.y), 0.) + length(max(q, 0.)) - .17; }
    void main(){ vec2 p = (u - .5) * vec2(1.8, 1.25); float d = box(p), i = -d; if (i < 0.) discard;
      vec2 n = normalize(vec2(box(p + vec2(.004, 0.)) - d, box(p + vec2(0., .004)) - d) + 1e-5);
      float l = dot(n, normalize(vec2(-.6, .8))), lit = .42 + 1.25 * max(0., l) + .7 * max(0., -l);
      vec3 rim = exp(-pow((vec3(i) - vec3(.014, .021, .029)) / .009, vec3(2.)));
      vec3 bend = exp(-pow((vec3(i) - vec3(.078, .090, .104)) / .016, vec3(2.))) * .12;
      float bevel = exp(-i / .06) * .10, s = p.x * .55 + p.y - sweep;
      float sheen = (exp(-pow((s - .32) / .13, 2.)) + .5 * exp(-pow((s - .62) / .05, 2.))) * .030;
      vec3 body = mix(vec3(.004, .016, .020), vec3(.014, .045, .052), u.y);
      gl_FragColor = vec4(body + ((rim + bend) * lit * vec3(.85, 1., 1.05) + vec3(.35, .9, .95) * bevel * lit + sheen) * (1. + hover * .8), 1.); }`,
};
function Panel({ kind, label, position, rotY, scale, seed, anchor, live, hand, studio }) {
  const g = useRef(), icon = useRef(), face = useRef();
  const [hover, setHover] = useState(false);
  const tex = useLabel(label, { w: 512, h: 96, size: 62, color: "#d6fbfd", center: true });
  const itex = useIconTexture(kind);
  const uniforms = useMemo(() => ({ hover: { value: 0 }, sweep: { value: 0 } }), []);
  const m = useMemo(() => ({ slow: null, pull: new THREE.Vector3(), world: new THREE.Vector3() }), []);
  useFrame(({ clock, pointer }, dt) => {
    const t = clock.elapsedTime + seed, k = hover ? 1 : 0, o = g.current, D = THREE.MathUtils.damp;
    // the hand leads, the glass follows a beat later
    if (!m.slow) { if (hand.lengthSq() === 0) m.pull.set(0, 0, 0); else m.slow = hand.clone(); }
    if (m.slow) { m.slow.lerp(hand, 1 - Math.exp(-0.5 * dt)); m.world.copy(hand).sub(m.slow).clampLength(0, 0.5); m.pull.lerp(m.world, 1 - Math.exp(-3 * dt)); }
    o.position.set(position[0] + m.pull.x * 0.45 + Math.sin(t * 0.5) * 0.03, position[1] + m.pull.y * 0.6 + Math.sin(t * 0.7) * 0.04, D(o.position.z, position[2] + k * 0.5, 5, dt));
    o.rotation.y = D(o.rotation.y, rotY + pointer.x * 0.14 + m.pull.x * 0.5, 4, dt);
    o.rotation.x = D(o.rotation.x, -pointer.y * 0.1 - m.pull.y * 0.4, 4, dt);
    const u = face.current.material.uniforms;
    u.hover.value = D(u.hover.value, k, 6, dt);
    u.sweep.value = o.rotation.y * 1.6 + o.rotation.x * 1.2 + Math.sin(t * 0.35) * 0.15;
    icon.current.material.color.copy(TEAL_GLOW).multiplyScalar(0.9 + k * 0.7);
    icon.current.scale.setScalar(D(icon.current.scale.x, 1 + k * 0.1, 8, dt));
    live.set(anchor[0] * scale, anchor[1] * scale, 0).applyEuler(o.rotation).add(o.position);
  });
  return (
    <group ref={g} position={position} rotation={[0, rotY, 0]} scale={scale}
      onPointerOver={(e) => { e.stopPropagation(); setHover(true); sceneState.focus = g.current.getWorldPosition(m.world.clone()); }}
      onPointerOut={() => { setHover(false); sceneState.focus = null; }}>
      <RoundedBox args={[1.72, 1.17, 0.14]} radius={0.065} smoothness={5}>
        <meshPhysicalMaterial color="#ffffff" transmission={1} thickness={0.9} roughness={0.04} ior={1.42} dispersion={4} envMap={studio} envMapIntensity={0.22} specularIntensity={0.12} />
      </RoundedBox>
      <mesh ref={face} position={[0, 0, 0.076]}>
        <planeGeometry args={[1.8, 1.25]} />
        <shaderMaterial args={[{ ...FACE, uniforms }]} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>
      <mesh ref={icon} position={[0, 0.13, 0.12]}>
        <planeGeometry args={[0.66, 0.66]} />
        <meshBasicMaterial map={itex} color={TEAL_GLOW} transparent toneMapped={false} depthWrite={false} />
      </mesh>
      <mesh position={[0, -0.38, 0.12]}>
        <planeGeometry args={[1.5, 0.281]} />
        <meshBasicMaterial map={tex} transparent toneMapped={false} depthWrite={false} />
      </mesh>
    </group>
  );
}

// depth: soft light far behind him, dust around him, out-of-focus lights right in front of the lens
function Atmosphere({ center }) {
  const [x, y] = center;
  return (
    <group>
      <Halo color="#1fa3ad" size={17} opacity={0.5} position={[x - 1, y + 1.5, -9]} />
      <Halo color="#5a49d6" size={13} opacity={0.38} position={[x + 5, y - 1.5, -8]} />
      <Halo color="#9df3f7" size={6} opacity={0.2} position={[x, y + 1.9, -3]} />
      <Sparkles count={70} scale={[13, 10, 8]} position={[x, y, -3.5]} size={2.6} speed={0.25} opacity={0.55} color="#9df3f7" />
      {[[-3.6, -2.2, 4.8, 1.5, TEAL], [2.2, -2.6, 5.4, 1.1, "#8b7cff"], [3.4, 1.9, 5.0, 0.8, TEAL], [-1.4, 2.6, 5.8, 0.5, "#bff8fb"]].map(([dx, dy, z, s, col], i) => (
        <Halo key={i} color={col} size={s} opacity={0.2} position={[x + dx * 0.8, y + dy * 0.8, z]} />
      ))}
    </group>
  );
}

export default function HeroStage({ isMobile }) {
  const L = isMobile ? MOBILE : DESKTOP;
  const studio = useStudio();
  const live = useMemo(() => PANELS.map(() => new THREE.Vector3()), []);
  const core = useMemo(() => new THREE.Vector3(...L.core.position), [L]);
  const { handR, handL } = sceneState;
  const [jx, jy, jz] = L.jason.position, top = jy + 1.45 * L.jason.scale; // chest height
  const [target] = useState(() => new THREE.Object3D());
  return (
    <group>
      <Atmosphere center={[jx, top - 1]} />
      {/* warm key so cream reads as cream, cool rims to lift him off the background */}
      <primitive object={target} position={[jx, top, jz]} />
      <spotLight target={target} position={[jx - 3.5, top + 4.5, jz + 7]} angle={0.6} penumbra={1} color="#fff0dc" intensity={190} decay={2} />
      <pointLight position={[jx + 3.2, top + 2.2, jz - 3]} color={TEAL} intensity={45} decay={2} distance={12} />
      <pointLight position={[jx - 3, top + 1.5, jz - 3]} color="#8b7cff" intensity={30} decay={2} distance={12} />
      <Core {...L.core} studio={studio} />
      <Jason {...L.jason} />
      <ApproveDriver />
      {PANELS.map((p, i) => <Panel key={p.kind} {...p} position={L.panels[i]} scale={L.panelScale} live={live[i]} hand={i % 2 ? handL : handR} studio={studio} />)}
      <LiveFiber from={handR} to={core} lift={0.1} />
      <LiveFiber from={handR} to={live[0]} lift={0.2} phase={0.2} />
      <LiveFiber from={core} to={live[2]} lift={0} phase={0.4} />
      <LiveFiber from={handL} to={live[1]} lift={0.3} phase={0.6} />
      <LiveFiber from={handL} to={live[3]} lift={-0.2} phase={0.8} />
    </group>
  );
}
