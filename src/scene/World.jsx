import { useEffect, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { ContactShadows, Environment, Lightformer, PerformanceMonitor } from "@react-three/drei";
import { Bloom, DepthOfField, EffectComposer, ToneMapping, Vignette } from "@react-three/postprocessing";
import * as THREE from "three";
import HeroStage from "./HeroStage";
import ProjectsStage from "./ProjectsStage";
import ShieldStage from "./ShieldStage";
import TimelineStage from "./TimelineStage";
import SignalStage from "./SignalStage";
import { BG, TEAL, clamp01, sceneState, smooth, stageZ } from "./shared";

// One camera path through five stations. DOM section ids drive the scroll position.
const IDS = ["home", "projects", "about", "experience", "contact"];
const POSES = [
  { cam: [0.2, 2.7, 11.0], look: [0, 1.3, -0.5] },
  { cam: [0, 1.9, 7.4], look: [0, 1.9, -4] },
  { cam: [-1.0, 1.7, 7.0], look: [1.6, 1.4, -1] },
  { cam: [0.6, 1.6, 7.0], look: [-1.0, 1.2, -4] },
  { cam: [0, 2.4, 7.0], look: [0, 2.8, -2] },
];
const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3(), look = new THREE.Vector3();

function Rig({ isMobile, reduced }) {
  const m = useRef({ tops: [0, 0, 0, 0, 0], n: 0 });
  useFrame((state, dt) => {
    if (m.current.n++ % 45 === 0) {
      m.current.tops = IDS.map((id) => {
        const el = document.getElementById(id);
        return el ? el.getBoundingClientRect().top + window.scrollY : 0;
      });
    }
    const vh = window.innerHeight, y = window.scrollY;
    const a = m.current.tops.map((t, i) => (i === 0 ? 0 : t - vh * 0.35));
    let target = IDS.length - 1;
    for (let i = 0; i < a.length - 1; i++) {
      if (y < a[i + 1]) { target = i + clamp01((y - a[i]) / Math.max(1, a[i + 1] - a[i])); break; }
    }
    sceneState.t = reduced ? 0 : THREE.MathUtils.damp(sceneState.t, target, 3, dt);

    const i = Math.min(IDS.length - 2, Math.floor(sceneState.t));
    const f = smooth(clamp01(sceneState.t - i));
    const p0 = POSES[i], p1 = POSES[Math.min(IDS.length - 1, i + 1)];
    tmpA.set(...p0.cam).lerp(tmpB.set(...p1.cam), f);
    tmpA.z += stageZ(i) + (stageZ(i + 1) - stageZ(i)) * f;
    look.set(...p0.look).lerp(tmpB.set(...p1.look), f);
    look.z += stageZ(i) + (stageZ(i + 1) - stageZ(i)) * f;
    // hero composition: scene to the right on desktop, lower half on mobile (text stays clear)
    const heroW = 1 - clamp01(sceneState.t);
    if (isMobile) look.y += 1.0 + 2.6 * heroW; else look.x -= 2.4 * heroW;
    if (!reduced) { tmpA.x += state.pointer.x * 0.5; tmpA.y += state.pointer.y * 0.25; }
    state.camera.position.copy(tmpA);
    state.camera.lookAt(look);
  });
  return null;
}

function Stages() {
  const refs = useRef([]);
  useFrame(() => refs.current.forEach((g, i) => g && (g.visible = Math.abs(sceneState.t - i) < 1.0)));
  const place = (i) => (el) => (refs.current[i] = el);
  return (
    <>
      <group ref={place(0)} position={[0, 0, stageZ(0)]}>
        <HeroStage />
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.3, -4]}>
          <circleGeometry args={[40, 64]} />
          <meshStandardMaterial color="#0e1315" roughness={0.35} metalness={0.8} envMapIntensity={0.5} />
        </mesh>
        <ContactShadows position={[0, -0.28, -1]} opacity={0.55} scale={14} blur={2.6} far={4} resolution={512} frames={1} color="#001417" />
      </group>
      <group ref={place(1)} position={[0, 0, stageZ(1)]}><ProjectsStage index={1} /></group>
      <group ref={place(2)} position={[0, 0, stageZ(2)]}><ShieldStage /></group>
      <group ref={place(3)} position={[0, 0, stageZ(3)]}><TimelineStage /></group>
      <group ref={place(4)} position={[0, 0, stageZ(4)]}><SignalStage /></group>
    </>
  );
}

export default function World({ reduced, isMobile, onReady }) {
  const [tier, setTier] = useState(2);
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const f = () => setVisible(!document.hidden);
    document.addEventListener("visibilitychange", f);
    return () => document.removeEventListener("visibilitychange", f);
  }, []);
  useEffect(() => { sceneState.reduced = reduced; }, [reduced]);
  const fx = [
    <Bloom key="b" intensity={0.9} luminanceThreshold={1} luminanceSmoothing={0.15} mipmapBlur />,
    <Vignette key="v" darkness={0.5} offset={0.3} />,
    <ToneMapping key="t" />,
  ];
  return (
    <Canvas
      dpr={[1, tier >= 2 ? 1.5 : 1]}
      frameloop={reduced ? "demand" : visible ? "always" : "never"}
      camera={{ fov: isMobile ? 55 : 38, near: 0.1, far: 120, position: [0.2, 2.7, 11] }}
      gl={{ antialias: false, powerPreference: "high-performance" }}
      eventSource={document.documentElement}
      eventPrefix="client"
      onCreated={onReady}
    >
      <PerformanceMonitor onDecline={() => setTier((t) => Math.max(0, t - 1))} />
      <color attach="background" args={[BG]} />
      <fogExp2 attach="fog" args={[BG, 0.05]} />
      <ambientLight intensity={0.18} />
      <directionalLight position={[-4, 6, 4]} intensity={0.7} color="#dffbff" />
      <Environment resolution={256} frames={1}>
        <Lightformer form="rect" intensity={7} position={[0, 6, -4]} scale={[14, 3, 1]} color="#ffffff" />
        <Lightformer form="rect" intensity={5} position={[-7, 2, 2]} rotation-y={Math.PI / 2} scale={[8, 4, 1]} color={TEAL} />
        <Lightformer form="rect" intensity={4} position={[7, 3, -2]} rotation-y={-Math.PI / 2} scale={[8, 3, 1]} color="#cfe9ff" />
        <Lightformer form="ring" intensity={4} position={[0, 2, 6]} scale={4} color="#ffffff" />
      </Environment>
      <Rig isMobile={isMobile} reduced={reduced} />
      <Stages />
      {tier >= 2 ? (
        <EffectComposer multisampling={4} disableNormalPass>
          {fx[0]}
          <DepthOfField focusDistance={0.1} focalLength={0.07} bokehScale={2} height={360} />
          {fx[1]}
          {fx[2]}
        </EffectComposer>
      ) : (
        <EffectComposer multisampling={tier >= 1 ? 4 : 0} disableNormalPass>
          {fx[0]}
          {fx[1]}
          {fx[2]}
        </EffectComposer>
      )}
    </Canvas>
  );
}
