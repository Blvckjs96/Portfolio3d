import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { sceneState, screenTexture, smooth, clamp01, TEAL } from "./shared";

const SCREENS = [
  { title: "Argo", tag: "Flagship", accent: TEAL },
  { title: "AI Therapist", tag: "Team project", accent: "#7fd6dc" },
  { title: "Feathers N' Fins", tag: "Team project", accent: "#7fd6dc" },
];

// Projects: glass panels open into an arc of screens around the camera.
export default function ProjectsStage({ index }) {
  const refs = useRef([]);
  const textures = useMemo(() => SCREENS.map((s) => screenTexture(s.title, s)), []);
  const geo = useMemo(() => new THREE.CylinderGeometry(7.5, 7.5, 2.6, 40, 1, true, -0.34, 0.68), []);
  useFrame(() => {
    const open = smooth(clamp01(1 - Math.abs(sceneState.t - index) * 1.4));
    refs.current.forEach((g, i) => {
      if (!g) return;
      const fan = (i - 1) * 0.72 * open + (i - 1) * 0.12; // closed: tight stack, open: wide arc
      g.rotation.y = -fan;
      g.position.y = 1.9 + (i === 0 ? 0.25 : 0) * open;
      g.scale.setScalar(0.55 + 0.45 * open);
    });
  });
  return (
    <group position={[0, 0, -2]}>
      {SCREENS.map((s, i) => (
        <group key={s.title} ref={(el) => (refs.current[i] = el)} position={[0, 1.9, 5]}>
          <mesh geometry={geo} rotation={[0, Math.PI, 0]}>
            <meshBasicMaterial map={textures[i]} side={THREE.DoubleSide} toneMapped={false} transparent opacity={0.16} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
