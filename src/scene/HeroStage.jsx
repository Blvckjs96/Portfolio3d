import { useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { MeshTransmissionMaterial, RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import Fiber from "./Fiber";
import { AMBER, AMBER_GLOW, TEAL, TEAL_GLOW, glow, sceneState, useLabel } from "./shared";

const CORE = [0, 2.0, -1.4];
const PAD = [0, 0.16, 2.0];

// ---- curved glass console (annular sector, extruded) -------------------------------------------
function Console() {
  const geo = useMemo(() => {
    const R1 = 3.5, R2 = 2.35, a0 = (200 * Math.PI) / 180, a1 = (340 * Math.PI) / 180;
    const s = new THREE.Shape();
    s.absarc(0, 0, R1, a0, a1, false);
    s.absarc(0, 0, R2, a1, a0, true);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2, curveSegments: 64 });
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);
  const edge = useMemo(() => new THREE.TorusGeometry(3.5, 0.012, 8, 128, (140 * Math.PI) / 180), []);
  return (
    <group position={[0, 0, -1.2]}>
      <mesh geometry={geo} position={[0, -0.05, 0]}>
        <MeshTransmissionMaterial color="#bfeef1" thickness={0.5} roughness={0.06} chromaticAberration={0.08} anisotropicBlur={0.1} ior={1.3} resolution={256} samples={5} backside={false} />
      </mesh>
      <mesh geometry={edge} rotation={[-Math.PI / 2, 0, (200 * Math.PI) / 180]} position={[0, 0.14, 0]}>
        <meshBasicMaterial color={TEAL_GLOW} toneMapped={false} />
      </mesh>
    </group>
  );
}

// ---- operator seat: clay placeholder. The character asset replaces this group. -----------------
function OperatorSlot() {
  return (
    <group position={[0, 0, -2.4]}>
      <RoundedBox args={[1.5, 0.35, 1.2]} radius={0.14} smoothness={4} position={[0, 0.3, 0]}>
        <meshStandardMaterial color="#e6d9c4" roughness={0.95} />
      </RoundedBox>
      <RoundedBox args={[1.5, 1.4, 0.3]} radius={0.14} smoothness={4} position={[0, 1.0, -0.55]}>
        <meshStandardMaterial color="#1c2b4a" roughness={0.9} />
      </RoundedBox>
    </group>
  );
}

// ---- AI core: chrome body in a dispersive glass shell -------------------------------------------
function Core() {
  const group = useRef(), inner = useRef(), innerMat = useRef(), ring1 = useRef(), ring2 = useRef();
  const teal = useMemo(() => new THREE.Color(TEAL), []);
  const amber = useMemo(() => new THREE.Color(AMBER), []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    group.current.rotation.y = t * 0.18;
    group.current.position.y = CORE[1] + Math.sin(t * 0.8) * 0.06;
    ring1.current.rotation.z = t * 0.35; ring2.current.rotation.x = t * 0.28;
    // approval pulse: the core flashes amber once the human has approved
    const a = sceneState.approve;
    const flash = a > 0.55 ? Math.sin(Math.min(1, (a - 0.55) / 0.45) * Math.PI) : 0;
    innerMat.current.color.copy(teal).lerp(amber, flash).multiplyScalar(3 + flash * 2);
    inner.current.scale.setScalar(1 + flash * 0.25);
  });
  return (
    <group ref={group} position={CORE}>
      <mesh>
        <icosahedronGeometry args={[0.62, 3]} />
        <meshStandardMaterial color="#d9e6ea" metalness={1} roughness={0.06} envMapIntensity={2.6} />
      </mesh>
      <mesh ref={inner}>
        <sphereGeometry args={[0.3, 24, 24]} />
        <meshBasicMaterial ref={innerMat} color={TEAL_GLOW} toneMapped={false} />
      </mesh>
      <mesh>
        <sphereGeometry args={[0.95, 48, 48]} />
        <MeshTransmissionMaterial thickness={0.9} roughness={0.02} color="#c8f7fb" chromaticAberration={0.22} ior={1.4} distortion={0} temporalDistortion={0} resolution={256} samples={5} backside={false} transmission={1} />
      </mesh>
      <mesh ref={ring1} rotation={[1.2, 0, 0]}>
        <torusGeometry args={[1.25, 0.008, 8, 128]} />
        <meshBasicMaterial color={TEAL_GLOW} toneMapped={false} />
      </mesh>
      <mesh ref={ring2} rotation={[0, 0.8, 0.9]}>
        <torusGeometry args={[1.5, 0.006, 8, 128]} />
        <meshBasicMaterial color={TEAL_GLOW} toneMapped={false} transparent opacity={0.7} />
      </mesh>
    </group>
  );
}

// ---- approval pad: the only amber object ---------------------------------------------------------
function ApprovePad() {
  const ring = useRef(), light = useRef(), disc = useRef(), pulse = useRef();
  const [hover, setHover] = useState(false);
  const up = useMemo(() => new THREE.Vector3(...PAD), []);
  const to = useMemo(() => new THREE.Vector3(...CORE), []);
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime;
    const a = sceneState.approve;
    if (a >= 0) sceneState.approve = a + dt / 1.5 > 1 ? -1 : a + dt / 1.5;
    const k = THREE.MathUtils.damp(ring.current.scale.x, hover ? 1.12 : 1, 8, dt);
    ring.current.scale.setScalar(k);
    const breathe = 0.85 + Math.sin(t * 2) * 0.15;
    light.current.intensity = (hover ? 2.2 : 1.1) * breathe + (a >= 0 ? 4 * Math.sin(Math.min(a, 1) * Math.PI) : 0);
    disc.current.material.color.copy(AMBER_GLOW).multiplyScalar(hover || a >= 0 ? 1.1 : 0.6);
    // pulse travels pad -> core in the first half of the approval animation
    const p = sceneState.approve;
    pulse.current.visible = p >= 0 && p < 0.55;
    if (pulse.current.visible) pulse.current.position.lerpVectors(up, to, p / 0.55);
  });
  const approve = (e) => { e.stopPropagation(); if (!sceneState.reduced) sceneState.approve = 0; };
  return (
    <group position={PAD}>
      <mesh ref={ring} onPointerOver={() => { setHover(true); document.body.style.cursor = "pointer"; }} onPointerOut={() => { setHover(false); document.body.style.cursor = ""; }} onClick={approve}>
        <cylinderGeometry args={[0.42, 0.46, 0.08, 48]} />
        <meshStandardMaterial color="#2a2f31" metalness={0.9} roughness={0.25} />
        <mesh ref={disc} position={[0, 0.045, 0]}>
          <cylinderGeometry args={[0.3, 0.3, 0.01, 48]} />
          <meshBasicMaterial color={AMBER_GLOW} toneMapped={false} />
        </mesh>
        <mesh position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.38, 0.012, 8, 64]} />
          <meshBasicMaterial color={AMBER_GLOW} toneMapped={false} />
        </mesh>
      </mesh>
      <pointLight ref={light} color={AMBER} position={[0, 0.6, 0]} distance={5} decay={2} intensity={1.1} />
      <mesh ref={pulse} visible={false} position={[0, 0, 0]}>
        <sphereGeometry args={[0.09, 16, 16]} />
        <meshBasicMaterial color={AMBER_GLOW} toneMapped={false} />
      </mesh>
    </group>
  );
}

// ---- floating glass module panels ----------------------------------------------------------------
function PanelContent({ kind }) {
  const m = <meshBasicMaterial color={TEAL_GLOW} toneMapped={false} transparent opacity={0.9} />;
  if (kind === "code")
    return <group>{[0.34, 0.14, -0.06, -0.26].map((y, i) => <mesh key={i} position={[-0.25 + (i % 2) * 0.12 + (i === 2 ? 0.12 : 0), y, 0.04]}><boxGeometry args={[0.9 - i * 0.14, 0.04, 0.005]} />{m}</mesh>)}</group>;
  if (kind === "database")
    return <group>{[0.22, 0, -0.22].map((y, i) => <mesh key={i} position={[0, y, 0.06]} rotation={[Math.PI / 2.4, 0, 0]}><torusGeometry args={[0.36, 0.012, 8, 48]} />{m}</mesh>)}</group>;
  if (kind === "security")
    return <mesh position={[0, 0, 0.05]}><ringGeometry args={[0.3, 0.33, 6]} />{m}</mesh>;
  return <group>{[0.26, 0, -0.26].map((y, i) => <mesh key={i} position={[i % 2 ? 0.2 : -0.2, y, 0.04]}><boxGeometry args={[0.7, 0.16, 0.005]} />{m}</mesh>)}</group>;
}

function Panel({ kind, label, position, rotY, scale = 1 }) {
  const g = useRef(), border = useRef();
  const [hover, setHover] = useState(false);
  const tex = useLabel(label, { w: 256, h: 64, size: 30 });
  const edges = useMemo(() => new THREE.EdgesGeometry(new THREE.BoxGeometry(1.8, 1.15, 0.05)), []);
  const base = useMemo(() => new THREE.Vector3(...position), [position]);
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime;
    const lift = hover ? 0.9 : 0;
    g.current.position.x = base.x;
    g.current.position.y = THREE.MathUtils.damp(g.current.position.y, base.y + Math.sin(t * 0.7 + base.x) * 0.07, 6, dt);
    g.current.position.z = THREE.MathUtils.damp(g.current.position.z, base.z + lift, 5, dt);
    border.current.color.copy(TEAL_GLOW).multiplyScalar(hover ? 2.2 : 0.8);
  });
  return (
    <group ref={g} position={position} rotation={[0, rotY, 0]} scale={scale}
      onPointerOver={(e) => { e.stopPropagation(); setHover(true); }} onPointerOut={() => setHover(false)}>
      <RoundedBox args={[1.8, 1.15, 0.05]} radius={0.06} smoothness={4}>
        <meshPhysicalMaterial color="#dff6f8" transmission={0.92} thickness={0.35} roughness={0.12} ior={1.25} transparent />
      </RoundedBox>
      <lineSegments geometry={edges}><lineBasicMaterial ref={border} color={TEAL_GLOW} toneMapped={false} /></lineSegments>
      <PanelContent kind={kind} />
      <mesh position={[-0.4, 0.48, 0.04]}><planeGeometry args={[0.8, 0.2]} /><meshBasicMaterial map={tex} transparent toneMapped={false} /></mesh>
    </group>
  );
}

// blurred glass shards close to the camera: shallow-focus foreground
function Foreground() {
  return (
    <group>
      <mesh position={[-4.2, 1.2, 4.6]} rotation={[0.2, 0.6, 0.3]}>
        <boxGeometry args={[1.4, 2.4, 0.08]} />
        <meshPhysicalMaterial color="#cfeff2" transmission={0.95} roughness={0.35} thickness={0.5} transparent />
      </mesh>
      <mesh position={[4.4, 3.0, 4.2]} rotation={[-0.3, -0.5, 0.2]}>
        <boxGeometry args={[1.1, 1.6, 0.08]} />
        <meshPhysicalMaterial color="#cfeff2" transmission={0.95} roughness={0.4} thickness={0.5} transparent />
      </mesh>
    </group>
  );
}

const PANELS = [
  { kind: "code", label: "CODE", position: [-2.9, 1.7, 0.2], rotY: 0.4 },
  { kind: "database", label: "DATABASE", position: [3.0, 1.1, -0.6], rotY: -0.45 },
  { kind: "security", label: "SECURITY", position: [-3.5, 0.2, -2.6], rotY: 0.55, scale: 0.9 },
  { kind: "chat", label: "CHAT / CRM", position: [3.7, 2.5, -3.0], rotY: -0.55, scale: 0.9 },
];
const FIBERS = [
  [CORE, [-1.2, 2.0, -0.8], [-2.9, 1.7, 0.1]],
  [CORE, [1.3, 1.6, -1.0], [3.0, 1.1, -0.6]],
  [CORE, [-1.6, 1.4, -2.2], [-3.4, 0.3, -2.6]],
  [CORE, [1.6, 2.4, -2.4], [3.6, 2.5, -3.0]],
  [CORE, [0.1, 1.2, 0.4], PAD],
].map((a) => a.map((p) => (Array.isArray(p) ? p : [...p])));

export default function HeroStage() {
  return (
    <group>
      <Console />
      <OperatorSlot />
      <Core />
      <ApprovePad />
      {PANELS.map((p) => <Panel key={p.kind} {...p} />)}
      {FIBERS.map((pts, i) => (
        <Fiber key={i} points={pts} pulses={i === 4 ? 1 : 2} phase={i * 0.21}
          color={glow(TEAL, i === 4 ? 1.4 : 1.8)} pulseColor={i === 4 ? AMBER_GLOW : TEAL_GLOW} />
      ))}
      <Foreground />
    </group>
  );
}
