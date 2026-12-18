import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { TEAL, TEAL_GLOW } from "./shared";

// About: "Power & Protection" shield.
export default function ShieldStage() {
  const group = useRef(), core = useRef(), r1 = useRef(), r2 = useRef(), r3 = useRef();
  const { geo, outline, inner } = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(0, 1.4);
    s.lineTo(1.1, 1.0);
    s.bezierCurveTo(1.1, -0.2, 0.7, -0.9, 0, -1.4);
    s.bezierCurveTo(-0.7, -0.9, -1.1, -0.2, -1.1, 1.0);
    s.lineTo(0, 1.4);
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.22, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 4, curveSegments: 48 });
    geo.center();
    const pts = s.getPoints(80).map((p) => new THREE.Vector3(p.x * 1.12, p.y * 1.12, 0));
    const outline = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 160, 0.016, 6, true);
    const inner = new THREE.ShapeGeometry(s, 32);
    return { geo, outline, inner };
  }, []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    group.current.rotation.y = Math.sin(t * 0.4) * 0.35;
    group.current.position.y = Math.sin(t * 0.7) * 0.08;
    core.current.scale.setScalar(1 + Math.sin(t * 2.2) * 0.12);
    r1.current.rotation.z = t * 0.4; r2.current.rotation.z = -t * 0.3; r3.current.rotation.x = t * 0.25;
  });
  return (
    <group position={[2.6, 1.6, -1]} scale={1.15}>
      <group ref={group}>
        <mesh geometry={geo}>
          <meshStandardMaterial color="#d9e6ea" metalness={1} roughness={0.07} envMapIntensity={1.5} />
        </mesh>
        <mesh geometry={inner} position={[0, 0, 0.2]} scale={0.78}>
          <meshPhysicalMaterial color={TEAL} transmission={0.7} thickness={0.4} roughness={0.1} transparent opacity={0.85} />
        </mesh>
        <mesh geometry={outline} position={[0, 0, 0.12]}>
          <meshBasicMaterial color={TEAL_GLOW} toneMapped={false} />
        </mesh>
        <mesh ref={core} position={[0, 0.05, 0.32]}>
          <sphereGeometry args={[0.2, 24, 24]} />
          <meshBasicMaterial color={TEAL_GLOW} toneMapped={false} />
        </mesh>
        <mesh ref={r1}><torusGeometry args={[1.55, 0.008, 8, 128]} /><meshBasicMaterial color={TEAL_GLOW} toneMapped={false} /></mesh>
        <mesh ref={r2} rotation={[0.5, 0, 0]}><torusGeometry args={[1.8, 0.006, 8, 128]} /><meshBasicMaterial color={TEAL_GLOW} toneMapped={false} transparent opacity={0.6} /></mesh>
        <mesh ref={r3} rotation={[0, 0.7, 0]}><torusGeometry args={[2.05, 0.005, 8, 128]} /><meshBasicMaterial color={TEAL_GLOW} toneMapped={false} transparent opacity={0.45} /></mesh>
      </group>
    </group>
  );
}
