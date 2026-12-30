import { memo, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer, PerformanceMonitor } from "@react-three/drei";
import { Bloom, BrightnessContrast, EffectComposer, ToneMapping, Vignette } from "@react-three/postprocessing";
import * as THREE from "three";
import Jason from "./Jason";
import Hall from "./Hall";
import { getStage, setStage } from "../lib/stage";
import HeroStage from "./HeroStage";
import ProjectsStage from "./ProjectsStage";
import AboutStage from "./AboutStage";
import TimelineStage from "./TimelineStage";
import SignalStage from "./SignalStage";
import Core from "./Core";
import { AZ, BG, CHAPTERS, START, STAND, STEP, TEAL, awayFrom, clamp01, drop, fitScreens, frameHero, framePhone, hallCube, lap, phone, quality, sceneState, smooth, warmUp } from "./shared";

const ACES = 6; // ToneMappingMode.ACES_FILMIC of postprocessing, which is not a direct dependency
const UP = new THREE.Vector3(0, 1, 0);
const PACE = 1 / (STEP * 3.03); // chapters in one of his metres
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
  const m = useRef({ jump: null, shown: [], spans: CHAPTERS.map(() => [0, 0]), n: 0, low: [], card: [370, 390, 81, 352], at: 0 });
  const { scene } = useThree();
  const tmp = useMemo(() => ({ cams: CHAPTERS.map(V), looks: CHAPTERS.map(V), cam: V(), look: V() }), []);
  useEffect(() => {
    const M = m.current, go = (e) => { const i = CHAPTERS.indexOf(e.target.closest?.('a[href^="#"]')?.hash.slice(1)); if (i >= 0) { M.jump = i; M.jumpAt = null; } }, free = () => { M.jump = null; };
    document.addEventListener("click", go); window.addEventListener("wheel", free, { passive: true }); window.addEventListener("touchmove", free, { passive: true });
    return () => { document.removeEventListener("click", go); window.removeEventListener("wheel", free); window.removeEventListener("touchmove", free); document.querySelectorAll("main .chapter, #home").forEach((el) => { el.style.opacity = ""; }); };
  }, []);
  useFrame((state, dt) => {
    const M = m.current, vw = window.innerWidth, vh = window.innerHeight, y = window.scrollY, aspect = vw / vh;
    const sideways = isMobile && aspect > 1 && vh <= 540; // a phone held sideways: index.css keeps the words at the left there
    if (M.n++ % 45 === 0) {
      M.spans = CHAPTERS.map((id) => { const r = document.getElementById(id)?.getBoundingClientRect(); return r ? [r.top + y, Math.max(r.top + y, r.bottom + y - vh)] : [1e6, 1e6]; });
      const card = document.querySelector("#home > *");
      const pin = document.querySelector("#experience .chapter-pin"), [head, picks] = pin?.children ?? [];
      const right = (el) => el.getBoundingClientRect().right;
      if (isMobile && picks) sideways ? framePhone(STAND.mobile[3], state.camera.fov, vw, vh, head.offsetTop - 22, vh - 10, Math.max(right(head), right(picks)) + 16) : framePhone(STAND.mobile[3], state.camera.fov, vw, vh, head.offsetTop + head.offsetHeight, picks.offsetTop - 22);
      // how far down the words reach beyond 390x844: short phones, a Dynamic Island or one more line all push the scene the same way
      [[2, "#projects .chapter-pin > *", 0.195], [4, "#contact .chapter-text", 0.26]].forEach(([i, q, usual]) => { const el = document.querySelector(q); M.low[i] = el && !sideways ? THREE.MathUtils.clamp((el.offsetTop + el.offsetHeight) / vh - usual, 0, 0.1) : 0; });
      M.names = isMobile ? 0 : Math.max(0, ...[...document.querySelectorAll("#projects .pick")].map(right));
      if (card) { const home = card.parentElement; M.card = [card.offsetLeft + card.offsetWidth, home.offsetLeft + home.offsetWidth, card.offsetTop, card.offsetTop + card.offsetHeight]; } // the card's right edge, the page's, the card's top and bottom
    }
    // a chapter holds still while its page is pinned; the camera travels during the screen in between
    let target = 0, hold = 0;
    for (let i = 0; i < CHAPTERS.length; i++) {
      const [a, b] = M.spans[i];
      if (y >= a) { target = i; hold = clamp01((y - a) / Math.max(1, b - a)); const next = M.spans[i + 1]; if (next && y > b) target = i + clamp01((y - b) / Math.max(1, next[0] - b)); }
    }
    // The page only says where to go. He walks there, and the camera, the light and the words keep his pace: nothing arrives before him.
    const now = state.clock.elapsedTime, N = CHAPTERS.length, step = Math.min(dt, 0.05);
    if (target !== M.target) { M.target = target; M.still = now; }
    if (M.jump !== null) M.jumpAt ??= now;
    if (M.jump !== null && target !== M.jump && now - M.jumpAt > 1.5) M.jump = null; // the page went elsewhere after all
    const goal = M.jump ?? target, way = (u) => goal - u;
    if (M.u === undefined) M.u = goal;
    // the same place has a number on every lap; a long way round becomes the short one, once the page has come to rest or said where it is going
    if (M.u < 0 || M.u > N - 1 || M.jump !== null || (now - M.still > 0.2 && !sceneState.going)) for (const k of [-N, N]) if (Math.abs(way(M.u + k)) < Math.abs(way(M.u)) - 0.01) { M.u += k; break; }
    const gap = way(M.u), far = Math.abs(gap), top = (1.45 + 0.85 * clamp01((far - 0.4) * 1.2)) * PACE, grip = 2.8 * PACE;
    sceneState.dir = far > 0.15 ? Math.sign(gap) : 0; // sent the other way he brakes, turns round step by step, and only then walks
    const want = Math.sign(gap) * Math.min(top * (sceneState.dir ? sceneState.facing : 1), Math.sqrt(1.5 * grip * far), far * 5);
    sceneState.v += THREE.MathUtils.clamp(want - sceneState.v, -grip * step, grip * step); M.u += sceneState.v * step;
    if (far < 0.0015 && Math.abs(sceneState.v) < 0.01) { M.u = goal; sceneState.v = 0; }
    sceneState.going = far > 0.02 || Math.abs(sceneState.v) > 0.03; sceneState.t = lap(M.u); sceneState.here = lap(Math.round(M.u));
    // a chapter's words come in as he walks up to them; they never keep a reader waiting for long
    CHAPTERS.forEach((id, i) => { const on = Math.max(clamp01((0.6 - awayFrom(i)) / 0.3), i === Math.round(target) ? clamp01((now - M.still - 2) * 2) : 0).toFixed(2); if (M.shown[i] !== on) { M.shown[i] = on; const el = document.getElementById(id); if (el) el.style.opacity = on === "1.00" ? "" : on; } });
    sceneState.hold = THREE.MathUtils.damp(sceneState.hold, hold, 4, dt);

    const P = STAND[isMobile ? "mobile" : "desktop"], { cams, looks, cam, look } = tmp;
    // framed for 16:10 and for 390x844; narrower windows step back from the same point
    const wide = Math.max(1, (isMobile ? 0.462 : 1.6) / aspect);
    P.forEach((p, i) => { looks[i].fromArray(p.look); cams[i].fromArray(p.cam).sub(looks[i]).multiplyScalar(wide).add(looks[i]); });
    // on a narrow desktop window the text card covers more of the frame: look further left, so he stays beside it
    if (!isMobile) [0, 8, 0, 0, 4].forEach((k, i) => { cams[i].x -= (wide - 1) * k; looks[i].x -= (wide - 1) * k; });
    if (M.names) {
      // Projects: the name buttons keep their size while the scene shrinks with the window, so the scene steps back a little more and moves right of them
      const fit = fitScreens(vw, vh, M.names), d = cams[2].distanceTo(looks[2]) / fit.s, x = (fit.right * d * 2 * Math.tan((state.camera.fov * Math.PI) / 360)) / vh;
      cams[2].sub(looks[2]).multiplyScalar(1 / fit.s).add(looks[2]); cams[2].x -= x; looks[2].x -= x;
    }
    if (isMobile) {
      const { D, y: y0, aside } = frameHero(M.card, vw, vh); M.aside = aside;
      looks[0].y = y0; cams[0].y = y0 + 0.7; cams[0].z = looks[0].z + D;
      // the heading needs the top: the scene sinks a little and steps back
      for (const i of [2, 4]) { const low = M.low[i] ?? 0; cams[i].sub(looks[i]).multiplyScalar(1 + low * 1.6).add(looks[i]); const d = low * (i === 4 ? 17 : 11); cams[i].y += d; looks[i].y += d; }
      cams[3].fromArray(P[3].cam); // framePhone counts on it
    }
    // an open case study takes one side of the screen; he steps to the other
    M.open = THREE.MathUtils.damp(M.open ?? 0, getStage().project >= 0 ? 1 : 0, 3.2, dt);
    if (isMobile) { cams[2].y -= M.open * 3.4; looks[2].y -= M.open * 3.4; } else { cams[2].x += M.open * 3; looks[2].x += M.open * 3; }
    const i = Math.floor(sceneState.t) % N, f = sceneState.t % 1, j = (i + 1) % N, away = Math.sin(f * Math.PI) ** 2;
    cam.copy(cams[i]).lerp(cams[j], f); look.copy(looks[i]).lerp(looks[j], f);
    // between chapters the camera tracks along the ring with him, a little wider and lower, and the near columns sweep past the lens
    cam.z += away * 2.2; cam.y -= away * 1.5; look.y += away * 0.3;
    // inside a chapter it never stops: a slow arc or a push in, always a function of the scroll alone, so scrolling back plays it backwards
    const lens = isMobile ? smooth(clamp01(1 - awayFrom(3))) : 0, calm = 1 - lens * 0.95, h = (sceneState.hold - 0.5) * (1 - away) * calm, { here } = sceneState;
    cam.x += h * [0, 1.2, 2.6, 1.6, 0][here]; cam.z -= h * [0, 1.3, 0.6, 1.0, 0][here];
    sceneState.az = sceneState.t * STEP;
    const time = state.clock.elapsedTime, lean = !isMobile ? state.pointer : tilt.current ?? { x: Math.sin(time * 0.32) * 0.7, y: Math.sin(time * 0.23) * 0.5 };
    sceneState.px = THREE.MathUtils.damp(sceneState.px, lean.x, 2.2, dt); sceneState.py = THREE.MathUtils.damp(sceneState.py, lean.y, 2.2, dt);
    cam.x += sceneState.px * 0.9 * calm; cam.y += sceneState.py * 0.4 * calm;
    cam.applyAxisAngle(UP, sceneState.az); look.applyAxisAngle(UP, sceneState.az);
    state.camera.position.copy(cam); state.camera.lookAt(look);
    // how far right of the middle each chapter sits. Sideways the words take the left 46 percent and he stands in the middle of the rest
    if (isMobile) { const c = state.camera, a = sideways ? vw * 0.23 : 0, A = [M.aside, a, a, phone.aside, a]; c.zoom = 1 + (phone.zoom - 1) * lens; c.setViewOffset(vw, vh, -(A[i] + (A[j] - A[i]) * smooth(f)), -phone.shift * lens, vw, vh); }
    scene.environmentRotation.set(0, sceneState.az, 0); // the soft studio light on him travels with the camera
  }, -2);
  return null;
}

// Warm key so cream reads as cream, cool rims to lift him off the hall: the lamps that follow him on his way.
function Lights() {
  const g = useRef();
  const [target] = useState(() => new THREE.Object3D());
  const top = 6.2;
  useFrame(() => { g.current.position.copy(sceneState.jason); g.current.rotation.y = sceneState.az; });
  return (
    <group ref={g}>
      <primitive object={target} position={[0, top, 0]} />
      <spotLight target={target} position={[-3.5, top + 4.5, 7]} angle={0.6} penumbra={1} color="#fff0dc" intensity={190} decay={2} />
      <pointLight position={[3.2, top + 2.2, -3]} color={TEAL} intensity={50} decay={2} distance={13} />
      <pointLight position={[-3, top + 1.5, -3]} color="#8b7cff" intensity={22} decay={2} distance={12} />
      <pointLight position={[0.5, 0.8, 2.6]} color={TEAL} intensity={6} decay={2} distance={7} />
    </group>
  );
}

// Films the empty hall once from where the core stands. Chrome, crystal, columns and splinters reflect that picture.
function Probe({ actors }) {
  const n = useRef(0);
  const { cube, film } = useMemo(() => {
    const cube = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    const film = new THREE.CubeCamera(0.5, 150, cube); film.position.set(0, 6, 0);
    return { cube, film };
  }, []);
  useEffect(() => () => { hallCube.value = null; cube.dispose(); }, [cube]);
  useFrame(({ gl, scene }) => {
    if (n.current++ !== 2) return;
    const floor = scene.getObjectByName("floor"), off = [actors.current, floor];
    off.forEach((o) => (o.visible = false)); film.update(gl, scene); off.forEach((o) => (o.visible = true));
    hallCube.value = cube.texture;
    scene.traverse((o) => { if (o.material?.userData?.hall) { o.material.envMap = cube.texture; o.material.needsUpdate = true; } });
  });
  return null;
}

// Nothing here is ever hidden, moved aside or scaled by the scroll: look back and the last chapter is still standing there.
// memo: a shader material is given its shader as a new object on every render, so r3f builds the material again and three compiles that shader again.
// When only the quality step, the tab's visibility or the warm-up changed, nothing in here has, and it must not render.
const Chapters = memo(function Chapters({ isMobile, mirror }) {
  const actors = useRef();
  return (
    <>
      <Hall isMobile={isMobile} mirror={mirror} />
      <group ref={actors}>
        <Lights />
        <Core />
        <Jason isMobile={isMobile} />
        {[HeroStage, AboutStage, ProjectsStage, TimelineStage, SignalStage].map((Stage, n) => (
          <group key={n} rotation={[0, AZ[n], 0]}><Stage isMobile={isMobile} /></group>
        ))}
      </group>
      <Probe actors={actors} />
    </>
  );
});

// Every chapter's shaders are built before the first frame, so neither the start nor a chapter's first appearance makes the page stand still.
// They are built for a buffer, not for the screen: the scene is only ever drawn into buffers (effects, mirror, refraction), and a shader built for the screen is a different one that nothing here uses.
// The browser builds them off the main thread. A frame drawn before they are done waits for each one, so no frame is drawn until they are.
function Warm({ onWarm }) {
  const { gl, scene, camera } = useThree();
  useEffect(() => warmUp({
    build: () => { const buffer = new THREE.WebGLRenderTarget(1, 1); gl.setRenderTarget(buffer); gl.compile(scene, camera); gl.setRenderTarget(null); buffer.dispose(); },
    programs: () => gl.info.programs, // not compileAsync: it polls materials that may be gone by then, and throws
    done: () => onWarm(true),
  }), [gl, scene, camera, onWarm]);
  return null;
}

// Glass sits on layer 1: the lens sees it, the floor mirror does not (it would cost a second refraction pass).
// On a slow device it bends a half-size picture of the hall: that extra pass then fills a quarter of the pixels, and only the crystal behind the shield turns a little softer.
function Lens({ lean }) {
  const { camera, raycaster, gl } = useThree();
  useEffect(() => { camera.layers.enable(1); raycaster.layers.enable(1); }, [camera, raycaster]);
  useEffect(() => { gl.transmissionResolutionScale = lean ? 0.5 : 1; }, [gl, lean]);
  return null;
}

export default function World({ isMobile, onReady }) {
  const [step, setStep] = useState(START);
  const q = quality(step.tier);
  useEffect(() => setStage({ lean: q.lean }), [q.lean]);
  const [warm, setWarm] = useState(false);
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const f = () => setVisible(!document.hidden);
    document.addEventListener("visibilitychange", f);
    return () => document.removeEventListener("visibilitychange", f);
  }, []);
  return (
    <Canvas
      dpr={q.dpr}
      frameloop={visible && warm ? "always" : "never"}
      camera={{ fov: isMobile ? 55 : 38, near: 0.3, far: 180, position: [0, 6.2, 29] }}
      gl={{ antialias: false, preserveDrawingBuffer: true, /* the page's glass reads this canvas */ powerPreference: "high-performance" }}
      eventSource={document.documentElement}
      eventPrefix="client"
      onCreated={onReady}
    >
      {/* drei alone waits for under 40 a second over 2.5 s: a picture at 45 to 54 a second stutters and would stay as it is.
          It counts one frame too many in each sample: 57 here is 54 on screen, three half seconds in a row. */}
      <PerformanceMonitor ms={500} iterations={3} bounds={(hz) => (hz > 100 ? [60, 100] : [57, 60])} onDecline={({ fps }) => setStep((s) => drop(s, fps))} />
      <fogExp2 attach="fog" args={[BG, 0.012]} />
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
      <Lens lean={q.lean} />
      <Chapters isMobile={isMobile} mirror={q.mirror} />
      <Warm onWarm={setWarm} />
      <EffectComposer multisampling={q.samples} disableNormalPass>
        <Bloom intensity={0.75} luminanceThreshold={1} luminanceSmoothing={0.15} mipmapBlur />
        <Vignette darkness={0.55} offset={0.3} />
        <ToneMapping mode={ACES} />
        <BrightnessContrast contrast={0.12} />
      </EffectComposer>
    </Canvas>
  );
}
