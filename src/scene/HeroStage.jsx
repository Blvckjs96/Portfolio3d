import { useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Sparkles } from "@react-three/drei";
import * as THREE from "three";
import Halo from "./Halo";
import { LiveFiber, Slab } from "./Glass";
import { NODES, drawIcon } from "../lib/icons";
import { LAYOUT, MONO, TEAL, faceUniforms, sceneState, studio, useCanvasTexture } from "./shared";

// Same scene on both, framed for each: he stands in the middle, one column of glass on either side.
const DESKTOP = {
  core: { position: [-0.82, 0.62, -0.8], scale: 0.56 },
  panels: [[-0.75, 3.4, -0.6], [3.95, 3.55, -1.2], [-0.72, -0.85, 0], [3.7, -0.55, 0.2]],
  panelScale: 0.78,
};
const MOBILE = {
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
export function Core({ position, scale }) {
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
        <meshPhysicalMaterial color="#ffffff" metalness={1} roughness={0.06} envMap={studio()} envMapIntensity={2.1} iridescence={0.8} iridescenceIOR={1.5} iridescenceThicknessRange={[260, 620]} />
      </mesh>
      <mesh ref={shell}>
        <sphereGeometry args={[0.92, 64, 64]} />
        <shaderMaterial args={[{ ...SHELL, uniforms }]} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>
      {[[ring1, 1.06, 0.016], [ring2, 1.17, 0.011]].map(([r, R, w], i) => (
        <mesh key={i} ref={r}>
          <torusGeometry args={[R, w, 12, 160]} />
          <meshStandardMaterial color="#ffffff" metalness={1} roughness={0.12} envMap={studio()} envMapIntensity={2.4} emissive={TEAL} emissiveIntensity={0.55} />
        </mesh>
      ))}
    </group>
  );
}

// ---- floating liquid-glass module panels -----------------------------------------------------------
function Panel({ kind, label, position, rotY, scale, seed, anchor, live, hand }) {
  const g = useRef(), icon = useRef();
  const [hover, setHover] = useState(false);
  const paint = useMemo(() => (c, w) => {
    drawIcon(c, NODES[kind], w / 2 - 110, 60, 220, "#c9fbfe", 1.5);
    c.font = `500 72px ${MONO}`; c.fillStyle = "#e2fdfe"; c.textAlign = "center"; c.fillText(label, w / 2, 400);
  }, [kind, label]);
  const tex = useCanvasTexture(704, 480, paint);
  const uniforms = useMemo(() => faceUniforms(1.8, 1.25), []);
  const m = useMemo(() => ({ slow: null, pull: new THREE.Vector3(), world: new THREE.Vector3() }), []);
  useFrame(({ clock, pointer }, dt) => {
    const t = clock.elapsedTime + seed, k = hover ? 1 : 0, o = g.current, D = THREE.MathUtils.damp;
    // the hand leads, the glass follows a beat later
    if (!m.slow) { if (hand.lengthSq() === 0) m.pull.set(0, 0, 0); else m.slow = hand.clone(); }
    if (m.slow) { m.slow.lerp(hand, 1 - Math.exp(-0.5 * dt)); m.world.copy(hand).sub(m.slow).clampLength(0, 0.5); m.pull.lerp(m.world, 1 - Math.exp(-3 * dt)); }
    const out = Math.max(0, sceneState.t - 0.12); // the glass drifts apart as the camera leaves
    o.position.set(position[0] + (position[0] > 1.9 ? Math.min(0, m.pull.x) : m.pull.x) * 0.45 + Math.sin(t * 0.5) * 0.03 + Math.sign(position[0] - 1.9) * out * 3, position[1] + m.pull.y * 0.6 + Math.sin(t * 0.7) * 0.04 + out * 2.5, D(o.position.z, position[2] + k * 0.5, 5, dt));
    o.rotation.y = D(o.rotation.y, rotY + pointer.x * 0.14 + m.pull.x * 0.5, 4, dt);
    o.rotation.x = D(o.rotation.x, -pointer.y * 0.1 - m.pull.y * 0.4, 4, dt);
    uniforms.hover.value = D(uniforms.hover.value, k, 6, dt);
    uniforms.sweep.value = o.rotation.y * 1.6 + o.rotation.x * 1.2 + Math.sin(t * 0.35) * 0.15;
    icon.current.material.color.setScalar(1.35 + k * 0.9);
    live.set(anchor[0] * scale, anchor[1] * scale, 0).applyEuler(o.rotation).add(o.position);
  });
  return (
    <group ref={g} position={position} rotation={[0, rotY, 0]} scale={scale}
      onPointerOver={(e) => { if (sceneState.t > 0.5) return; e.stopPropagation(); setHover(true); sceneState.focus = g.current.getWorldPosition(m.world.clone()); }}
      onPointerOut={() => { setHover(false); sceneState.focus = null; }}>
      <Slab w={1.8} h={1.25} uniforms={uniforms}>
        <mesh ref={icon} position={[0, 0, 0.12]} raycast={() => null}>
          <planeGeometry args={[1.7, 1.159]} />
          <meshBasicMaterial map={tex} transparent toneMapped={false} depthWrite={false} />
        </mesh>
      </Slab>
    </group>
  );
}

// depth: soft light far behind him, dust around him, out-of-focus lights right in front of the lens
function Atmosphere({ center }) {
  const [x, y] = center;
  return (
    <group>
      <Halo color="#1fa3ad" size={17} opacity={0.22} position={[x - 1, y + 1.5, -9]} />
      <Halo color="#5a49d6" size={13} opacity={0.38} position={[x + 5, y - 1.5, -8]} />
      <Halo color="#9df3f7" size={6} opacity={0.2} position={[x, y + 1.9, -3]} />
      <Sparkles count={70} scale={[13, 10, 8]} position={[x, y, -3.5]} size={2.6} speed={0.25} opacity={0.55} color="#9df3f7" />
      {[[-3.6, -2.2, 4.8, 1.5, TEAL], [2.2, -2.6, 5.4, 1.1, "#8b7cff"], [3.4, 1.9, 5.0, 0.8, TEAL], [-1.4, 2.6, 5.8, 0.5, "#bff8fb"]].map(([dx, dy, z, s, col], i) => (
        <Halo key={i} color={col} size={s} opacity={0.2} position={[x + dx * 0.8, y + dy * 0.8, z]} />
      ))}
    </group>
  );
}

const answer = (u) => { u.boost.value = sceneState.flash * 1.4; };

export default function HeroStage({ isMobile }) {
  const L = isMobile ? MOBILE : DESKTOP, J = LAYOUT[isMobile ? "mobile" : "desktop"].jason;
  const live = useMemo(() => PANELS.map(() => new THREE.Vector3()), []);
  const core = useMemo(() => new THREE.Vector3(...L.core.position), [L]);
  const { handR, handL } = sceneState;
  return (
    <group>
      <Atmosphere center={[J.position[0], J.position[1] + 1.45 * J.scale - 1]} />
      <Core {...L.core} />
      {PANELS.map((p, i) => <Panel key={p.kind} {...p} position={L.panels[i]} scale={L.panelScale} live={live[i]} hand={i % 2 ? handL : handR} />)}
      <LiveFiber from={handR} to={core} lift={0.1} drive={answer} />
      <LiveFiber from={handR} to={live[0]} lift={0.2} phase={0.2} drive={answer} />
      <LiveFiber from={core} to={live[2]} lift={0} phase={0.4} drive={answer} />
      <LiveFiber from={handL} to={live[1]} lift={0.3} phase={0.6} drive={answer} />
      <LiveFiber from={handL} to={live[3]} lift={-0.2} phase={0.8} drive={answer} />
    </group>
  );
}
