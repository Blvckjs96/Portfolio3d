import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { TEAL_GLOW, useLabel } from "./shared";

const NODES = [
  { z: 6, label: "2023" },
  { z: 2, label: "2024" },
  { z: -2, label: "2025" },
  { z: -6, label: "NOW" },
];

function Node({ z, label, x }) {
  const orb = useRef(), halo = useRef();
  const tex = useLabel(label, { w: 256, h: 64, size: 38 });
  useFrame(({ camera }) => {
    const d = Math.abs(camera.position.z - (halo.current.parent.parent.position.z + z));
    const k = THREE.MathUtils.clamp(1 - d / 9, 0.12, 1);
    orb.current.material.color.copy(TEAL_GLOW).multiplyScalar(0.4 + k * 1.6);
    halo.current.scale.setScalar(0.6 + k * 0.7);
    halo.current.material.opacity = 0.05 + k * 0.15;
  });
  return (
    <group position={[x, 1.2, z]}>
      <mesh ref={orb}><sphereGeometry args={[0.14, 20, 20]} /><meshBasicMaterial color={TEAL_GLOW} toneMapped={false} /></mesh>
      <mesh ref={halo}><sphereGeometry args={[0.3, 20, 20]} /><meshBasicMaterial color={TEAL_GLOW} toneMapped={false} transparent opacity={0.2} depthWrite={false} /></mesh>
      <mesh position={[0.9, 0.35, 0]}><planeGeometry args={[1.2, 0.3]} /><meshBasicMaterial map={tex} transparent toneMapped={false} /></mesh>
    </group>
  );
}

// Experience: a line of light with nodes that brighten as the camera passes.
export default function TimelineStage() {
  const line = useMemo(() => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(-1.2, 1.2, 14), new THREE.Vector3(-0.6, 1.3, 4), new THREE.Vector3(-1.0, 1.1, -4), new THREE.Vector3(-1.6, 1.2, -14)]), 120, 0.02, 6), []);
  return (
    <group position={[4.4, 0, -2]}>
      <group>
        <mesh geometry={line}><meshBasicMaterial color={TEAL_GLOW} toneMapped={false} transparent opacity={0.7} /></mesh>
        {NODES.map((n, i) => <Node key={n.label} {...n} x={-0.9 - (i % 2) * 0.3} />)}
      </group>
    </group>
  );
}
