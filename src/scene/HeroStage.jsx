import { useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { MeshTransmissionMaterial, RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import Fiber from "./Fiber";
import Jason from "./Jason";
import { NODES, iconSvg } from "../lib/icons";
import { AMBER, AMBER_GLOW, TEAL, TEAL_GLOW, glow, sceneState, useLabel } from "./shared";

const CORE = [0.6, 2.3, -1.8];
const JASON = { position: [3.1, -0.28, -0.4], rotationY: -0.6, scale: 2.3 };
// where his raised right hand (the decision light) sits in stage space
const HAND = new THREE.Vector3(-0.39, 1.45, 0.34).multiplyScalar(JASON.scale).applyAxisAngle(new THREE.Vector3(0, 1, 0), JASON.rotationY).add(new THREE.Vector3(...JASON.position)).toArray();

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
    innerMat.current.color.copy(teal).lerp(amber, flash).multiplyScalar(8 + flash * 3);
    inner.current.scale.setScalar(1 + flash * 0.25);
  });
  return (
    <group ref={group} position={CORE}>
      <pointLight position={[1.4, 1.1, 1.6]} color="#ffffff" intensity={9} distance={3.2} decay={2} />
      <pointLight position={[-1.5, -0.6, 1.4]} color="#8b7cff" intensity={10} distance={3.2} decay={2} />
      {/* two lit arcs inside the glass shell: the chrome reflects light, the shell splits them into colour */}
      <mesh rotation={[0.5, 0, 0.5]}>
        <torusGeometry args={[0.8, 0.014, 8, 64, 1.9]} />
        <meshBasicMaterial color={glow("#ffffff", 2.6)} toneMapped={false} />
      </mesh>
      <mesh rotation={[-0.6, 0.5, 3.5]}>
        <torusGeometry args={[0.78, 0.012, 8, 64, 1.5]} />
        <meshBasicMaterial color={glow("#8b7cff", 3)} toneMapped={false} />
      </mesh>
      <mesh>
        <icosahedronGeometry args={[0.62, 3]} />
        <meshPhysicalMaterial color="#f4fbff" metalness={1} roughness={0.04} envMapIntensity={8} iridescence={1} iridescenceIOR={1.6} iridescenceThicknessRange={[200, 700]} clearcoat={1} />
      </mesh>
      <mesh ref={inner}>
        <sphereGeometry args={[0.42, 24, 24]} />
        <meshBasicMaterial ref={innerMat} color={TEAL_GLOW} toneMapped={false} />
      </mesh>
      <mesh>
        <sphereGeometry args={[0.95, 48, 48]} />
        <MeshTransmissionMaterial thickness={0.2} roughness={0} color="#ffffff" chromaticAberration={2.4} anisotropicBlur={0.25} ior={1.25} distortion={0} temporalDistortion={0} resolution={512} samples={10} backside={false} transmission={0.85} />
      </mesh>
      <mesh ref={ring1} rotation={[1.2, 0, 0]}>
        <torusGeometry args={[1.25, 0.03, 16, 160]} />
        <meshStandardMaterial color="#f4fbff" metalness={1} roughness={0.05} envMapIntensity={8} emissive={TEAL} emissiveIntensity={1.0} />
      </mesh>
      <mesh ref={ring2} rotation={[0, 0.8, 0.9]}>
        <torusGeometry args={[1.5, 0.022, 16, 160]} />
        <meshStandardMaterial color="#f4fbff" metalness={1} roughness={0.05} envMapIntensity={8} emissive={TEAL} emissiveIntensity={0.9} />
      </mesh>
      {/* HDR halo: passes the bloom threshold so the core reads as a light source */}
      <mesh>
        <sphereGeometry args={[1.18, 32, 32]} />
        <meshBasicMaterial color={glow(TEAL, 0.9)} toneMapped={false} transparent opacity={0.22} side={THREE.BackSide} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
    </group>
  );
}

// ---- approval clock: Jason starts it (nod + decision light), the core and fibres answer it -------
function ApproveDriver() {
  const pulse = useRef();
  const from = useMemo(() => new THREE.Vector3(...HAND), []);
  const to = useMemo(() => new THREE.Vector3(...CORE), []);
  useFrame((_, dt) => {
    const a = sceneState.approve;
    if (a >= 0) sceneState.approve = a + dt / 1.8 > 1 ? -1 : a + dt / 1.8;
    const p = sceneState.approve;
    pulse.current.visible = p >= 0.3 && p < 0.7;
    if (pulse.current.visible) pulse.current.position.lerpVectors(from, to, (p - 0.3) / 0.4);
  });
  return (
    <mesh ref={pulse} visible={false}>
      <sphereGeometry args={[0.09, 16, 16]} />
      <meshBasicMaterial color={AMBER_GLOW} toneMapped={false} />
    </mesh>
  );
}

// ---- floating liquid-glass module panels ---------------------------------------------------------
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

function Panel({ kind, label, position, rotY, scale = 1, seed = 0 }) {
  const g = useRef(), slab = useRef(), icon = useRef(), rim = useRef();
  const [hover, setHover] = useState(false);
  const tex = useLabel(label, { w: 256, h: 64, size: 30 });
  const itex = useIconTexture(kind);
  const base = useMemo(() => new THREE.Vector3(...position), [position]);
  const world = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ clock, pointer }, dt) => {
    const t = clock.elapsedTime + seed;
    const k = hover ? 1 : 0;
    // drift, follow the pointer with a slow tilt, come forward on hover, wobble like a drop of liquid
    g.current.position.x = base.x + Math.sin(t * 0.5) * 0.06;
    g.current.position.y = THREE.MathUtils.damp(g.current.position.y, base.y + Math.sin(t * 0.7) * 0.09, 6, dt);
    g.current.position.z = THREE.MathUtils.damp(g.current.position.z, base.z + k * 0.9, 5, dt);
    g.current.rotation.y = THREE.MathUtils.damp(g.current.rotation.y, rotY + pointer.x * 0.25 + Math.sin(t * 0.4) * 0.04, 4, dt);
    g.current.rotation.x = THREE.MathUtils.damp(g.current.rotation.x, -pointer.y * 0.18 + Math.sin(t * 0.6) * 0.03, 4, dt);
    const w = 1 + Math.sin(t * 1.3) * 0.012;
    slab.current.scale.set(w, 2 - w, 1);
    rim.current.color.copy(TEAL_GLOW).multiplyScalar(0.6 + k * 1.8 + Math.sin(t * 1.1) * 0.15);
    icon.current.material.color.copy(TEAL_GLOW).multiplyScalar(0.9 + k * 1.6);
    icon.current.scale.setScalar(THREE.MathUtils.damp(icon.current.scale.x, 1 + k * 0.12, 8, dt));
  });
  return (
    <group ref={g} position={position} rotation={[0, rotY, 0]} scale={scale}
      onPointerOver={(e) => { e.stopPropagation(); setHover(true); sceneState.focus = g.current.getWorldPosition(world); }}
      onPointerOut={() => { setHover(false); sceneState.focus = null; }}>
      <mesh ref={slab}>
        <RoundedBox args={[1.8, 1.25, 0.16]} radius={0.12} smoothness={6} creaseAngle={0.4}>
          <meshPhysicalMaterial color="#e8fbfd" transmission={1} thickness={1.1} roughness={0.05} ior={1.45} dispersion={0.7}
            iridescence={0.35} iridescenceIOR={1.3} envMapIntensity={2.2} clearcoat={1} clearcoatRoughness={0.05}
            attenuationColor="#7fe6ee" attenuationDistance={2.5} transparent />
        </RoundedBox>
      </mesh>
      <mesh>
        <RoundedBox args={[1.84, 1.29, 0.04]} radius={0.14} smoothness={6}>
          <meshBasicMaterial ref={rim} color={TEAL_GLOW} toneMapped={false} transparent opacity={0.16} depthWrite={false} />
        </RoundedBox>
      </mesh>
      <mesh ref={icon} position={[0, 0.06, 0.1]}>
        <planeGeometry args={[0.78, 0.78]} />
        <meshBasicMaterial map={itex} color={TEAL_GLOW} transparent toneMapped={false} depthWrite={false} />
      </mesh>
      <mesh position={[0, -0.46, 0.1]}><planeGeometry args={[0.9, 0.225]} /><meshBasicMaterial map={tex} transparent toneMapped={false} /></mesh>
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
  { kind: "code", label: "CODE", position: [-0.5, 3.5, -0.2], rotY: 0.3, seed: 0 },
  { kind: "database", label: "DATABASE", position: [1.9, 3.9, -2.6], rotY: -0.3, seed: 1.3, scale: 0.9 },
  { kind: "chat", label: "CHAT / CRM", position: [-1.3, 0.9, 0.0], rotY: 0.35, scale: 0.95, seed: 2.6 },
  { kind: "security", label: "SECURITY", position: [1.7, 0.6, 0.6], rotY: -0.25, scale: 0.9, seed: 3.9 },
];
const FIBERS = PANELS.map((p) => [CORE, [(CORE[0] + p.position[0]) / 2, (CORE[1] + p.position[1]) / 2 + 0.3, (CORE[2] + p.position[2]) / 2], p.position]);
FIBERS.push([CORE, [(CORE[0] + HAND[0]) / 2, (CORE[1] + HAND[1]) / 2 + 0.4, (CORE[2] + HAND[2]) / 2], HAND]);

export default function HeroStage() {
  return (
    <group>
      <Console />
      <Core />
      <Jason {...JASON} />
      <ApproveDriver />
      {PANELS.map((p) => <Panel key={p.kind} {...p} />)}
      {FIBERS.map((pts, i) => (
        <Fiber key={i} points={pts} pulses={i === 4 ? 1 : 2} phase={i * 0.21}
          color={glow(TEAL, i === 4 ? 1.4 : 1.8)} pulseColor={i === 4 ? AMBER_GLOW : TEAL_GLOW} />
      ))}
      <Foreground />
    </group>
  );
}
