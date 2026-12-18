import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import { AMBER, AMBER_GLOW, TEAL, TEAL_GLOW, glow, useLabel } from "./shared";

const A = new THREE.Vector3(-6.2, 2.6, 0);   // inbox
const C = new THREE.Vector3(-3.0, 3.0, 0);   // approval checkpoint
const B = new THREE.Vector3(5.6, 2.6, 0);    // CRM

// Contact: a message travels to the checkpoint, waits for approval (amber), then continues to the CRM.
export default function SignalStage() {
  const packet = useRef(), packetMat = useRef(), ring = useRef(), ringMat = useRef(), rows = useRef([]);
  const teal = useMemo(() => new THREE.Color(TEAL), []);
  const amber = useMemo(() => new THREE.Color(AMBER), []);
  const l1 = useMemo(() => new THREE.LineCurve3(A, C), []);
  const l2 = useMemo(() => new THREE.CatmullRomCurve3([C, new THREE.Vector3(1, 3.4, -1), B]), []);
  const geo1 = useMemo(() => new THREE.TubeGeometry(l1, 24, 0.014, 6), [l1]);
  const geo2 = useMemo(() => new THREE.TubeGeometry(l2, 64, 0.014, 6), [l2]);
  const inboxTex = useLabel("INBOX", { w: 256, h: 64, size: 34 });
  const crmTex = useLabel("CRM", { w: 256, h: 64, size: 34 });
  const gateTex = useLabel("APPROVE", { w: 320, h: 64, size: 34, color: "#ffd48a" });
  useFrame(({ clock }) => {
    const u = (clock.elapsedTime % 8) / 8;
    let pos, wait = 0, done = 0;
    if (u < 0.36) pos = l1.getPoint(u / 0.36);
    else if (u < 0.6) { pos = C; wait = Math.sin(((u - 0.36) / 0.24) * Math.PI); }
    else { pos = l2.getPoint(Math.min(1, (u - 0.6) / 0.34)); done = u > 0.94 ? 1 : 0; }
    packet.current.position.copy(pos);
    packetMat.current.color.copy(teal).lerp(amber, u >= 0.36 && u < 0.6 ? 1 : 0).multiplyScalar(3);
    ring.current.scale.setScalar(1 + wait * 0.18);
    ringMat.current.color.copy(AMBER_GLOW).multiplyScalar(0.5 + wait * 1.2);
    rows.current.forEach((m, i) => m && m.color.copy(i === 0 && done ? AMBER_GLOW : glow(TEAL, 1.2)));
  });
  return (
    <group position={[0, 0, -2]}>
      <mesh geometry={geo1}><meshBasicMaterial color={glow(TEAL, 1.6)} toneMapped={false} transparent opacity={0.6} /></mesh>
      <mesh geometry={geo2}><meshBasicMaterial color={glow(TEAL, 1.6)} toneMapped={false} transparent opacity={0.6} /></mesh>
      <mesh ref={packet}><boxGeometry args={[0.28, 0.2, 0.04]} /><meshBasicMaterial ref={packetMat} color={TEAL_GLOW} toneMapped={false} /></mesh>
      {/* approval checkpoint: the only amber */}
      <group position={C.toArray()}>
        <mesh ref={ring}><torusGeometry args={[0.55, 0.02, 10, 64]} /><meshBasicMaterial ref={ringMat} color={AMBER_GLOW} toneMapped={false} /></mesh>
        <mesh position={[0, -0.95, 0]}><planeGeometry args={[1.6, 0.32]} /><meshBasicMaterial map={gateTex} transparent toneMapped={false} /></mesh>
      </group>
      {/* inbox + CRM glass panels */}
      <group position={A.toArray()}>
        <RoundedBox args={[1.5, 1.0, 0.05]} radius={0.06}><meshPhysicalMaterial color="#dff6f8" transmission={0.92} thickness={0.35} roughness={0.12} transparent /></RoundedBox>
        <mesh position={[-0.2, 0.55, 0.05]}><planeGeometry args={[0.8, 0.2]} /><meshBasicMaterial map={inboxTex} transparent toneMapped={false} /></mesh>
      </group>
      <group position={B.toArray()} rotation={[0, -0.3, 0]}>
        <RoundedBox args={[2.2, 1.5, 0.05]} radius={0.06}><meshPhysicalMaterial color="#dff6f8" transmission={0.92} thickness={0.35} roughness={0.12} transparent /></RoundedBox>
        <mesh position={[-0.55, 0.9, 0.05]}><planeGeometry args={[0.8, 0.2]} /><meshBasicMaterial map={crmTex} transparent toneMapped={false} /></mesh>
        {[0.4, 0, -0.4].map((y, i) => (
          <mesh key={y} position={[0, y, 0.04]}><boxGeometry args={[1.7, 0.1, 0.005]} /><meshBasicMaterial ref={(el) => (rows.current[i] = el)} color={glow(TEAL, 1.2)} toneMapped={false} transparent opacity={0.9} /></mesh>
        ))}
      </group>
    </group>
  );
}
