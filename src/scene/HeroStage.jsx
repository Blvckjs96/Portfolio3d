import { useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Sparkles } from "@react-three/drei";
import * as THREE from "three";
import { LiveFiber, Slab } from "./Glass";
import { NODES, drawIcon } from "../lib/icons";
import { CORE, MONO, TEAL_GLOW, faceUniforms, feed, power, sceneState, traffic, useCanvasTexture, weight } from "./shared";

// Four modules hang between him and the core. He conducts them; nothing is tied to him.
const DESKTOP = { panels: [[-1.5, 8.5, 8], [1.9, 9.2, 5], [-2.2, 2.9, 10.5], [1.9, 2.5, 9]], s: 0.98 };
const MOBILE = { panels: [[-3.0, 8.9, 8], [-0.1, 9.2, 5], [-2.3, 2.4, 11], [-0.5, 3.0, 8.4]], s: 0.72 };
const PANELS = [
  { kind: "code", label: "CODE", rotY: 0.1, seed: 0 },
  { kind: "database", label: "DATABASE", rotY: -0.16, seed: 1.3 },
  { kind: "chat", label: "CHAT / CRM", rotY: 0.12, seed: 2.6 },
  { kind: "security", label: "SECURITY", rotY: -0.14, seed: 3.9 },
];

// ---- floating liquid-glass module panels -----------------------------------------------------------
function Panel({ i, kind, label, position, rotY, scale, seed, live, hand, flow }) {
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
    o.position.set(position[0] + m.pull.x * 0.4 + Math.sin(t * 0.5) * 0.03, position[1] + m.pull.y * 0.5 + Math.sin(t * 0.7) * 0.04, D(o.position.z, position[2] + k * 0.5, 5, dt));
    o.rotation.y = D(o.rotation.y, rotY + pointer.x * 0.14 + m.pull.x * 0.5, 4, dt);
    o.rotation.x = D(o.rotation.x, -pointer.y * 0.1 - m.pull.y * 0.4, 4, dt);
    uniforms.hover.value = D(uniforms.hover.value, k, 6, dt);
    uniforms.sweep.value = o.rotation.y * 1.6 + o.rotation.x * 1.2 + Math.sin(t * 0.35) * 0.15;
    const w = power(0); uniforms.show.value = w * (1 + (flow.target === i ? flow.lit : 0) * 0.9);
    icon.current.material.opacity = weight(0); icon.current.material.color.setScalar((1.2 + k * 0.9 + (flow.target === i ? flow.lit : 0) * 0.8));
    o.getWorldPosition(live);
  });
  return (
    <group ref={g} position={position} rotation={[0, rotY, 0]} scale={scale}
      onPointerOver={(e) => { if (sceneState.t > 0.5) return; e.stopPropagation(); setHover(true); sceneState.focus = g.current.getWorldPosition(m.world.clone()); }}
      onPointerOut={() => { setHover(false); sceneState.focus = null; }}>
      <Slab chapter={0} w={1.8} h={1.25} uniforms={uniforms}>
        <mesh ref={icon} position={[0, 0, 0.12]} raycast={() => null}>
          <planeGeometry args={[1.7, 1.159]} />
          <meshBasicMaterial map={tex} transparent toneMapped={false} depthWrite={false} />
        </mesh>
      </Slab>
    </group>
  );
}

const LINKS = [[0, 1], [1, 3], [2, 3]]; // box to box, never past his hands
export default function HeroStage({ isMobile }) {
  const L = isMobile ? MOBILE : DESKTOP, { handR, handL } = sceneState;
  const live = useMemo(() => PANELS.map(() => new THREE.Vector3()), []), flow = useMemo(() => ({ target: 0, lit: 0, head: () => -9 }), []);
  useFrame(({ clock }) => { Object.assign(flow, traffic(clock.elapsedTime, 4)); if (Math.round(sceneState.t) === 0) sceneState.energy = flow.energy; }, -1);
  return (
    <group>
      {PANELS.map((p, i) => <Panel key={p.kind} i={i} {...p} position={L.panels[i]} scale={L.s} live={live[i]} hand={i % 2 ? handL : handR} flow={flow} />)}
      {live.map((v, i) => <LiveFiber key={i} from={v} to={CORE} lift={[2.6, 1.6, -2.2, -1.2][i]} back={-1.6} width={0.8} drive={(u) => feed(u, flow, i, 0)} />)}
      {LINKS.map(([a, b]) => <LiveFiber key={`${a}${b}`} from={live[a]} to={live[b]} lift={a === 2 ? -0.5 : 0.4} back={0.3} drive={(u) => { u.tint.value.copy(TEAL_GLOW).multiplyScalar(0.75 * weight(0)); }} />)}
      <Sparkles count={60} scale={[14, 10, 9]} position={[-1, 6, 6]} size={2.2} speed={0.2} opacity={0.4} color="#9df3f7" />
    </group>
  );
}
