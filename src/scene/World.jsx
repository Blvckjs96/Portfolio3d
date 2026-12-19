import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Environment, Lightformer, PerformanceMonitor } from "@react-three/drei";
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
const ACES = 6; // ToneMappingMode.ACES_FILMIC of postprocessing, which is not a direct dependency
const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3(), look = new THREE.Vector3();

function Rig({ isMobile }) {
  const m = useRef({ tops: [0, 0, 0, 0, 0], n: 0, card: 352 });
  useFrame((state, dt) => {
    if (m.current.n++ % 45 === 0) {
      m.current.tops = IDS.map((id) => {
        const el = document.getElementById(id);
        return el ? el.getBoundingClientRect().top + window.scrollY : 0;
      });
      const card = document.querySelector("#home > *");
      if (card) m.current.card = card.offsetHeight + parseFloat(getComputedStyle(card).marginTop);
    }
    const vh = window.innerHeight, y = window.scrollY;
    const a = m.current.tops.map((t, i) => (i === 0 ? 0 : t - vh * 0.35));
    let target = IDS.length - 1;
    for (let i = 0; i < a.length - 1; i++) {
      if (y < a[i + 1]) { target = i + clamp01((y - a[i]) / Math.max(1, a[i + 1] - a[i])); break; }
    }
    sceneState.t = THREE.MathUtils.damp(sceneState.t, target, 3, dt);

    const i = Math.min(IDS.length - 2, Math.floor(sceneState.t));
    const f = smooth(clamp01(sceneState.t - i));
    const p0 = POSES[i], p1 = POSES[Math.min(IDS.length - 1, i + 1)];
    tmpA.set(...p0.cam).lerp(tmpB.set(...p1.cam), f);
    tmpA.z += stageZ(i) + (stageZ(i + 1) - stageZ(i)) * f;
    look.set(...p0.look).lerp(tmpB.set(...p1.look), f);
    look.z += stageZ(i) + (stageZ(i + 1) - stageZ(i)) * f;
    // hero composition: scene to the right on desktop, lower half on mobile (text stays clear)
    const heroW = 1 - clamp01(sceneState.t);
    const aspect = window.innerWidth / vh;
    if (isMobile) {
      look.y += 1.2 + 2.9 * heroW; look.x += 1.3 * heroW; tmpA.x += 1.3 * heroW; tmpA.z += 3.2 * heroW;
      // framed for 390x844: zoom and slide so the group always fills what the text card leaves free
      const free = Math.max(0.3, 1 - m.current.card / vh);
      const zoom = Math.min(1.9, Math.max(0.583 / free, 0.462 / aspect, 0.8));
      const dy = (0.5 - free / 2 - 0.22 / zoom) * 15.2 * zoom * heroW;
      tmpA.z += (zoom - 1) * 14.8 * heroW; tmpA.y += dy; look.y += dy;
    } else {
      look.x -= 1.4 * heroW;
      // framed for 16:10; narrower windows step back and keep the group against the right edge
      const zoom = Math.max(1, 1.6 / aspect);
      const dx = zoom > 1 ? (0.383 / zoom - (aspect / 2 - 0.403 / zoom - 0.013)) * 8 * zoom * heroW : 0;
      tmpA.z += (zoom - 1) * 11.5 * heroW; tmpA.x += dx; look.x += dx;
    }
    tmpA.x += state.pointer.x * 0.5; tmpA.y += state.pointer.y * 0.25;
    state.camera.position.copy(tmpA);
    state.camera.lookAt(look);
  });
  return null;
}

// Soft teal/violet glow far behind everything: gives the glass something to refract.
function Backdrop() {
  const ref = useRef();
  const tex = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 1024; c.height = 512;
    const g = c.getContext("2d");
    g.fillStyle = "#070b0d"; g.fillRect(0, 0, 1024, 512);
    [[0.42, 0.55, 0.55, "rgba(51,194,204,0.55)"], [0.78, 0.35, 0.4, "rgba(139,124,255,0.28)"], [0.2, 0.8, 0.35, "rgba(12,138,153,0.4)"], [0.6, 0.95, 0.5, "rgba(51,194,204,0.25)"]].forEach(([x, y, r, col]) => {
      const gr = g.createRadialGradient(x * 1024, y * 512, 0, x * 1024, y * 512, r * 512);
      gr.addColorStop(0, col); gr.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = gr; g.fillRect(0, 0, 1024, 512);
    });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }, []);
  useFrame(({ camera }) => {
    ref.current.position.copy(camera.position).add(new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).multiplyScalar(60));
    ref.current.quaternion.copy(camera.quaternion);
  });
  return (
    <mesh ref={ref} renderOrder={-10}>
      <planeGeometry args={[150, 75]} />
      <meshBasicMaterial map={tex} fog={false} depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

function Stages({ isMobile }) {
  const refs = useRef([]);
  useFrame(() => refs.current.forEach((g, i) => g && (g.visible = Math.abs(sceneState.t - i) < 0.6)));
  const place = (i) => (el) => (refs.current[i] = el);
  return (
    <>
      <group ref={place(0)} position={[0, 0, stageZ(0)]}>
        <HeroStage isMobile={isMobile} />
      </group>
      <group ref={place(1)} position={[0, 0, stageZ(1)]}><ProjectsStage index={1} /></group>
      <group ref={place(2)} position={[0, 0, stageZ(2)]}><ShieldStage /></group>
      <group ref={place(3)} position={[0, 0, stageZ(3)]}><TimelineStage /></group>
      <group ref={place(4)} position={[0, 0, stageZ(4)]}><SignalStage /></group>
    </>
  );
}

// The hero gets its depth from layers of light; lens blur only fades in once the camera leaves him.
function HeroFocus({ dof }) {
  useFrame(() => { if (dof.current) dof.current.blendMode.opacity.value = clamp01(sceneState.t * 3 - 0.5); });
  return null;
}

export default function World({ isMobile, onReady }) {
  const dof = useRef(null);
  const [tier, setTier] = useState(2);
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const f = () => setVisible(!document.hidden);
    document.addEventListener("visibilitychange", f);
    return () => document.removeEventListener("visibilitychange", f);
  }, []);
  const fx = [
    <Bloom key="b" intensity={0.9} luminanceThreshold={1} luminanceSmoothing={0.15} mipmapBlur />,
    <Vignette key="v" darkness={0.5} offset={0.3} />,
    <ToneMapping key="t" mode={ACES} />,
  ];
  return (
    <Canvas
      dpr={[1, tier >= 2 ? 1.5 : 1]}
      frameloop={visible ? "always" : "never"}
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
        <Lightformer form="rect" intensity={2.2} position={[0, 3, 9]} scale={[12, 6, 1]} color="#dffbff" />
        <Lightformer form="rect" intensity={3} position={[-4, 5, 5]} rotation-x={Math.PI / 3} scale={[6, 1.2, 1]} color="#ffffff" />
      </Environment>
      <Rig isMobile={isMobile} />
      <HeroFocus dof={dof} />
      <Backdrop />
      <Stages isMobile={isMobile} />
      {tier >= 2 ? (
        <EffectComposer multisampling={4} disableNormalPass>
          {fx[0]}
          <DepthOfField ref={dof} worldFocusDistance={12} worldFocusRange={7} bokehScale={1.6} height={720} />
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
