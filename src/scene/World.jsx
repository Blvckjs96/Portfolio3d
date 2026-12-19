import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer, PerformanceMonitor } from "@react-three/drei";
import { Bloom, EffectComposer, ToneMapping, Vignette } from "@react-three/postprocessing";
import * as THREE from "three";
import Jason from "./Jason";
import Hall from "./Hall";
import { getStage } from "../lib/stage";
import HeroStage from "./HeroStage";
import ProjectsStage from "./ProjectsStage";
import AboutStage from "./AboutStage";
import TimelineStage from "./TimelineStage";
import SignalStage from "./SignalStage";
import { AZ, BG, CHAPTERS, LAYOUT, TEAL, UNIT, clamp01, sceneState, smooth } from "./shared";

// Camera stands per chapter, in the frame of that chapter (Jason at the origin, feet at y = 0).
// The hero keeps its own framing below; the bearing around him (AZ) turns the whole stand.
const DESKTOP = [null,
  { cam: [0.2, 6.7, 18.4], look: [0.1, 5.0, 0] },
  { cam: [-0.4, 6.2, 15.4], look: [-0.7, 5.35, 0] },
  { cam: [2.0, 6.9, 19.6], look: [4.1, 5.0, 0] },
  { cam: [1.6, 6.3, 16.2], look: [2.5, 4.9, 0] },
];
const MOBILE = [null,
  { cam: [0, 7.2, 16.6], look: [0, 6.6, 0] },
  { cam: [0.2, 6.4, 14.8], look: [0.2, 4.6, 0] },
  { cam: [0, 7.0, 16.4], look: [0, 5.9, 0] },
  { cam: [0.3, 6.6, 15.6], look: [0.3, 5.4, 0] },
];
const ACES = 6; // ToneMappingMode.ACES_FILMIC of postprocessing, which is not a direct dependency
const UP = new THREE.Vector3(0, 1, 0);
const V = () => new THREE.Vector3();

// Phones: lean follows the device when it reports tilt without asking (iOS wants a permission prompt, so it drifts).
function useTilt() {
  const tilt = useRef(null);
  useEffect(() => {
    const f = (e) => {
      if (e.gamma == null) return;
      const t = (tilt.current ??= { g: e.gamma, b: e.beta, x: 0, y: 0 });
      t.g += (e.gamma - t.g) * 0.01; t.b += (e.beta - t.b) * 0.01; // however the phone is held becomes the middle
      t.x = THREE.MathUtils.clamp((e.gamma - t.g) / 18, -1, 1); t.y = THREE.MathUtils.clamp((t.b - e.beta) / 18, -1, 1);
    };
    window.addEventListener("deviceorientation", f);
    return () => window.removeEventListener("deviceorientation", f);
  }, []);
  return tilt;
}

function Rig({ isMobile }) {
  const tilt = useTilt();
  const m = useRef({ spans: CHAPTERS.map(() => [0, 0]), n: 0, card: 352, at: 0 });
  const { scene } = useThree();
  const tmp = useMemo(() => ({ cams: CHAPTERS.map(V), looks: CHAPTERS.map(V), cam: V(), look: V(), j: V() }), []);
  useFrame((state, dt) => {
    const M = m.current, vh = window.innerHeight, y = window.scrollY, aspect = window.innerWidth / vh;
    if (M.n++ % 45 === 0) {
      M.spans = CHAPTERS.map((id) => { const r = document.getElementById(id)?.getBoundingClientRect(); return r ? [r.top + y, Math.max(r.top + y, r.bottom + y - vh)] : [1e6, 1e6]; });
      const card = document.querySelector("#home > *");
      if (card) M.card = card.offsetHeight + parseFloat(getComputedStyle(card).marginTop);
    }
    // a chapter holds still while its page is pinned; the camera travels during the screen in between
    let target = 0, hold = 0;
    for (let i = 0; i < CHAPTERS.length; i++) {
      const [a, b] = M.spans[i];
      if (y >= a) { target = i; hold = clamp01((y - a) / Math.max(1, b - a)); const next = M.spans[i + 1]; if (next && y > b) target = i + clamp01((y - b) / Math.max(1, next[0] - b)); }
    }
    sceneState.t = M.snap ? THREE.MathUtils.damp(sceneState.t, target, 4, dt) : target; M.snap = true;
    sceneState.hold = THREE.MathUtils.damp(sceneState.hold, hold, 4, dt);

    const { jason } = LAYOUT[isMobile ? "mobile" : "desktop"], P = isMobile ? MOBILE : DESKTOP, k = jason.scale / UNIT, { cams, looks, cam, look } = tmp;
    tmp.j.fromArray(jason.position);
    // ---- hero stand: scene to the right on desktop, lower half on mobile (text stays clear) ----
    cam.set(0.2, 2.7, 11); look.set(0, 1.3, -0.5);
    if (isMobile) {
      look.y += 4.1; look.x += 1.3; cam.x += 1.3; cam.z += 3.2;
      // framed for 390x844: zoom and slide so the group always fills what the text card leaves free
      const free = Math.max(0.3, 1 - M.card / vh), zoom = Math.min(1.9, Math.max(0.583 / free, 0.462 / aspect, 0.8)), dy = (0.5 - free / 2 - 0.22 / zoom) * 15.2 * zoom;
      cam.z += (zoom - 1) * 14.8; cam.y += dy; look.y += dy;
    } else {
      look.x -= 1.4;
      // framed for 16:10; narrower windows step back and keep the group against the right edge
      const zoom = Math.max(1, 1.6 / aspect), dx = zoom > 1 ? (0.383 / zoom - (aspect / 2 - 0.403 / zoom - 0.013)) * 8 * zoom : 0;
      cam.z += (zoom - 1) * 11.5; cam.x += dx; look.x += dx;
    }
    cams[0].copy(cam).sub(tmp.j).divideScalar(k); looks[0].copy(look).sub(tmp.j).divideScalar(k);
    const wide = isMobile ? Math.max(1, 0.462 / aspect) : Math.max(1, 1.6 / aspect);
    for (let i = 1; i < P.length; i++) { looks[i].fromArray(P[i].look); cams[i].fromArray(P[i].cam).sub(looks[i]).multiplyScalar(wide).add(looks[i]); }

    // short phones: let the scene sink a little, the heading needs the top
    if (isMobile) { const s = Math.min(1.6, Math.max(0, aspect - 0.462) * 13); for (const i of [1, 3, 4]) { cams[i].y += s; looks[i].y += s; } }
    // an open case study takes one side of the screen; he steps to the other
    M.open = THREE.MathUtils.damp(M.open ?? 0, getStage().project >= 0 ? 1 : 0, 3.2, dt);
    if (isMobile) { cams[1].y -= M.open * 3.4; looks[1].y -= M.open * 3.4; } else { cams[1].x += M.open * 5.4; looks[1].x += M.open * 5.4; }
    const i = Math.min(CHAPTERS.length - 2, Math.floor(sceneState.t)), f = smooth(clamp01(sceneState.t - i)), away = Math.sin(f * Math.PI);
    cam.copy(cams[i]).lerp(cams[i + 1], f); look.copy(looks[i]).lerp(looks[i + 1], f);
    // between chapters the camera swings wide around him, low over the floor, and the near columns sweep past the lens
    cam.multiplyScalar(1 + away * (isMobile ? 0.1 : 0.2)); cam.y += away * (i % 2 ? 1.1 : -1.4); look.y += away * 0.5;
    // inside a chapter it never stops: a slow orbit, a push in, and along the years a real travelling shot
    const h = (sceneState.hold - 0.5) * (1 - away), here = Math.round(sceneState.t), slide = here === 3 ? h * (isMobile ? 0.5 : 1.1) : 0, drift = here === 1 ? h * 0.22 : here === 2 ? h * 0.1 : here === 3 ? h * -0.16 : 0;
    cam.x += slide * 2.6; look.x += slide; if (here === 2) cam.z -= h * 1.1;
    sceneState.az = AZ[i] + (AZ[i + 1] - AZ[i]) * f;
    const time = state.clock.elapsedTime, lean = !isMobile ? state.pointer : tilt.current ?? { x: Math.sin(time * 0.32) * 0.7, y: Math.sin(time * 0.23) * 0.5 };
    sceneState.px = THREE.MathUtils.damp(sceneState.px, lean.x, 2.2, dt); sceneState.py = THREE.MathUtils.damp(sceneState.py, lean.y, 2.2, dt);
    cam.x += sceneState.px * 0.9; cam.y += sceneState.py * 0.4;
    cam.applyAxisAngle(UP, sceneState.az + drift).multiplyScalar(k).add(tmp.j); look.applyAxisAngle(UP, sceneState.az).multiplyScalar(k).add(tmp.j);
    state.camera.position.copy(cam); state.camera.lookAt(look);
    scene.environmentRotation.set(0, sceneState.az, 0); // the soft studio light on him travels with the camera
  }, -2);
  return null;
}

// Warm key so cream reads as cream, cool rims to lift him off the hall. Turns with the camera.
function Lights({ jason }) {
  const g = useRef();
  const [target] = useState(() => new THREE.Object3D());
  const top = 1.45 * jason.scale;
  useFrame(() => { g.current.rotation.y = sceneState.az; });
  return (
    <group ref={g} position={jason.position}>
      <primitive object={target} position={[0, top, 0]} />
      <spotLight target={target} position={[-3.5, top + 4.5, 7]} angle={0.6} penumbra={1} color="#fff0dc" intensity={190} decay={2} />
      <pointLight position={[3.2, top + 2.2, -3]} color={TEAL} intensity={50} decay={2} distance={13} />
      <pointLight position={[-3, top + 1.5, -3]} color="#8b7cff" intensity={30} decay={2} distance={12} />
      <pointLight position={[0.5, 0.8, 2.6]} color={TEAL} intensity={9} decay={2} distance={7} />
    </group>
  );
}

function Chapters({ isMobile, mirror }) {
  const refs = useRef([]), hall = useRef(), { jason } = LAYOUT[isMobile ? "mobile" : "desktop"], k = jason.scale / UNIT;
  useFrame(() => {
    refs.current.forEach((g, i) => g && (g.visible = Math.abs(sceneState.t - i) < (i ? 0.6 : 0.75)));
    hall.current.rotation.y = sceneState.px * 0.022; // the far layers slip a little further than the camera alone would show
  }, -1);
  const place = (i) => (el) => (refs.current[i] = el);
  return (
    <>
      <group ref={hall} position={jason.position} scale={k}><Hall isMobile={isMobile} mirror={mirror} /></group>
      <Lights jason={jason} />
      <Jason {...jason} isMobile={isMobile} />
      <group ref={place(0)}><HeroStage isMobile={isMobile} /></group>
      {[ProjectsStage, AboutStage, TimelineStage, SignalStage].map((Stage, n) => (
        <group key={n} ref={place(n + 1)} position={jason.position} scale={k} rotation={[0, AZ[n + 1], 0]}><Stage isMobile={isMobile} /></group>
      ))}
    </>
  );
}

// Every chapter's shaders are built once at the start, so no chapter stutters when it first appears.
function Warm() {
  const { gl, scene, camera } = useThree();
  useEffect(() => { gl.compile(scene, camera); /* not compileAsync: it polls materials that may be gone by then, and throws */ }, [gl, scene, camera]);
  return null;
}

// Glass sits on layer 1: the lens sees it, the floor mirror does not (it would cost a second refraction pass).
function Lens() {
  const { camera, raycaster } = useThree();
  useEffect(() => { camera.layers.enable(1); raycaster.layers.enable(1); }, [camera, raycaster]);
  return null;
}

export default function World({ isMobile, onReady }) {
  const [tier, setTier] = useState(2);
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const f = () => setVisible(!document.hidden);
    document.addEventListener("visibilitychange", f);
    return () => document.removeEventListener("visibilitychange", f);
  }, []);
  return (
    <Canvas
      dpr={[1, tier >= 2 ? 1.5 : 1]}
      frameloop={visible ? "always" : "never"}
      camera={{ fov: isMobile ? 55 : 38, near: 0.1, far: 160, position: [0.2, 2.7, 11] }}
      gl={{ antialias: false, preserveDrawingBuffer: true, /* the page's glass reads this canvas */ powerPreference: "high-performance" }}
      eventSource={document.documentElement}
      eventPrefix="client"
      onCreated={onReady}
    >
      <PerformanceMonitor onDecline={() => setTier((t) => Math.max(0, t - 1))} />
      <fogExp2 attach="fog" args={[BG, 0.016]} />
      <color attach="background" args={[BG]} />
      <ambientLight intensity={0.18} />
      <Environment resolution={256} frames={1}>
        <Lightformer form="rect" intensity={7} position={[0, 6, -4]} scale={[14, 3, 1]} color="#ffffff" />
        <Lightformer form="rect" intensity={5} position={[-7, 2, 2]} rotation-y={Math.PI / 2} scale={[8, 4, 1]} color={TEAL} />
        <Lightformer form="rect" intensity={4} position={[7, 3, -2]} rotation-y={-Math.PI / 2} scale={[8, 3, 1]} color="#cfe9ff" />
        <Lightformer form="ring" intensity={4} position={[0, 2, 6]} scale={4} color="#ffffff" />
        <Lightformer form="rect" intensity={2.2} position={[0, 3, 9]} scale={[12, 6, 1]} color="#dffbff" />
        <Lightformer form="rect" intensity={3} position={[-4, 5, 5]} rotation-x={Math.PI / 3} scale={[6, 1.2, 1]} color="#ffffff" />
      </Environment>
      <Rig isMobile={isMobile} />
      <Lens />
      <Chapters isMobile={isMobile} mirror={tier > 0} />
      <Warm />
      <EffectComposer multisampling={tier >= 1 ? 4 : 0} disableNormalPass>
        <Bloom intensity={0.75} luminanceThreshold={1} luminanceSmoothing={0.15} mipmapBlur />
        <Vignette darkness={0.55} offset={0.3} />
        <ToneMapping mode={ACES} />
      </EffectComposer>
    </Canvas>
  );
}
