import { useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { TEAL_GLOW, clamp01, sceneState, useLabel } from "./shared";

// A vertical beam in the left gutter, level with the DOM timeline. The lit front travels down it with
// the scroll position inside the Experience section; each year node ignites as the front reaches it.
const NODES = [
  { y: 3.6, label: "2023", at: 0.1 },
  { y: 1.8, label: "2024", at: 0.38 },
  { y: 0.0, label: "2025", at: 0.62 },
  { y: -1.8, label: "NOW", at: 0.88 },
];
const TOP = 5.2, BOTTOM = -3.4;
const progress = { p: 0 };

function Node({ y, label, at }) {
  const orb = useRef(), halo = useRef();
  const tex = useLabel(label, { w: 256, h: 64, size: 34 });
  useFrame((_, dt) => {
    const k = THREE.MathUtils.smoothstep(progress.p, at - 0.06, at + 0.04);
    orb.current.material.color.copy(TEAL_GLOW).multiplyScalar(0.35 + k * 2.4);
    halo.current.scale.setScalar(0.5 + k * 0.9);
    halo.current.material.opacity = THREE.MathUtils.damp(halo.current.material.opacity, 0.04 + k * 0.28, 6, dt);
  });
  return (
    <group position={[0, y, 0]}>
      <mesh ref={orb}><sphereGeometry args={[0.13, 20, 20]} /><meshBasicMaterial color={TEAL_GLOW} toneMapped={false} /></mesh>
      <mesh ref={halo}><sphereGeometry args={[0.3, 20, 20]} /><meshBasicMaterial color={TEAL_GLOW} toneMapped={false} transparent opacity={0.1} depthWrite={false} /></mesh>
      <mesh position={[-0.18, 0.02, 0]}><planeGeometry args={[1.0, 0.25]} /><meshBasicMaterial map={tex} transparent toneMapped={false} /></mesh>
    </group>
  );
}

export default function TimelineStage() {
  const lit = useRef();
  const narrow = useThree((s) => s.size.width < 768);
  useFrame((_, dt) => {
    if (Math.abs(sceneState.t - 3) > 0.7) return;
    const el = document.getElementById("experience");
    if (!el) return;
    const r = el.getBoundingClientRect();
    const target = clamp01((innerHeight * 0.55 - r.top) / Math.max(1, r.height - innerHeight * 0.3));
    progress.p = THREE.MathUtils.damp(progress.p, target, 5, dt);
    const h = (TOP - BOTTOM) * progress.p;
    lit.current.scale.y = Math.max(0.001, h);
    lit.current.position.y = TOP - h / 2;
  });
  const H = TOP - BOTTOM;
  return (
    <group position={[narrow ? -2.0 : -5.0, 1.2, -2]}>
      <mesh position={[0, (TOP + BOTTOM) / 2, 0]}>
        <boxGeometry args={[0.03, H, 0.03]} />
        <meshBasicMaterial color={TEAL_GLOW} toneMapped={false} transparent opacity={0.18} />
      </mesh>
      <mesh ref={lit}>
        <boxGeometry args={[0.07, 1, 0.07]} />
        <meshBasicMaterial color={TEAL_GLOW} toneMapped={false} />
      </mesh>
      {NODES.map((n) => <Node key={n.label} {...n} />)}
    </group>
  );
}
