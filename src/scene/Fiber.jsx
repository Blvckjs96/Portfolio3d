import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { TEAL_GLOW } from "./shared";

// A glowing fibre (tube) with small light pulses travelling along it.
export default function Fiber({ points, color = TEAL_GLOW, radius = 0.012, pulses = 2, speed = 0.18, phase = 0, pulseColor = color }) {
  const curve = useMemo(() => new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), [points]);
  const geo = useMemo(() => new THREE.TubeGeometry(curve, 72, radius, 6, false), [curve, radius]);
  const refs = useRef([]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    refs.current.forEach((m, i) => m && m.position.copy(curve.getPoint((t * speed + i / pulses + phase) % 1)));
  });
  return (
    <group>
      <mesh geometry={geo}>
        <meshBasicMaterial color={color} toneMapped={false} transparent opacity={0.55} />
      </mesh>
      {Array.from({ length: pulses }, (_, i) => (
        <mesh key={i} ref={(el) => (refs.current[i] = el)}>
          <sphereGeometry args={[radius * 3.2, 12, 12]} />
          <meshBasicMaterial color={pulseColor} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}
