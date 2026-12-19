import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Slab, Stream } from "./Glass";
import Halo from "./Halo";
import { experiences } from "../constants";
import { getStage, setStage } from "../lib/stage";
import { AMBER_GLOW, DISPLAY, MONO, TEAL_GLOW, faceUniforms, onGlass, sceneState, shade, useCanvasTexture, weight, wrapText } from "./shared";

// The years hang on one stream of light that leaves his hand. x, y, z of every stop, plus where the stream ends.
const DESKTOP = { path: [[-7, 0.9, 1], [-3, 0.5, 2.2], [1.5, 1.7, 0.6], [4.3, 6.6, 0.2], [7.3, 7.4, -0.3], [10.3, 6.5, 0.2], [13.4, 7.3, -0.4], [15.5, 7.2, -3]], first: 3, cards: true, s: 1 };
const MOBILE = { path: [[-5, 1, 1], [-3.6, 4.6, 1.4], [-3.1, 8.3, 0.2], [-1.05, 9.4, -0.4], [1.05, 8.8, 0], [3.0, 9.7, -0.5], [5.5, 10, -3]], first: 2, cards: false, s: 0.95 };
const W = 2.65, H = 1.97;
const curveAt = (L, i) => (L.first + i) / (L.path.length - 1);

function Stop({ i, p, L, front }) {
  const item = experiences[i], ring = useRef(), core = useRef(), halo = useRef(), card = useRef(), label = useRef(), face0 = useRef(), txt = useRef();
  const world = useMemo(() => new THREE.Vector3(), []), hot = useMemo(() => ({ k: 0, h: 0, over: false }), []);
  const year = useCanvasTexture(256, 96, useMemo(() => (c, w) => { c.font = `500 ${L.cards ? 50 : 58}px ${MONO}`; c.textAlign = "center"; c.fillStyle = "#e6fdfe"; c.fillText(item.year, w / 2, 66); }, [item, L]));
  const face = useCanvasTexture(760, 566, useMemo(() => (c, w, h) => {
    shade(c, w, h); c.font = `600 66px ${DISPLAY}`; c.fillStyle = "#f4fbfc"; const n = wrapText(c, item.short, 56, 120, 660, 70, 3);
    c.font = `400 50px ${DISPLAY}`; c.fillStyle = "#9fd9de"; wrapText(c, item.job, 56, 120 + n * 70 + 14, 650, 56, 2);
    c.font = `500 34px ${MONO}`; c.fillStyle = "#63e4ec"; c.fillText(item.date, 56, 500);
  }, [item]));
  const uniforms = useMemo(() => faceUniforms(W, H), []);
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime + i, w = weight(3), D = THREE.MathUtils.damp, on = getStage().year === i;
    const reached = THREE.MathUtils.smoothstep(front.v, curveAt(L, i) - 0.03, curveAt(L, i) + 0.005);
    hot.k = D(hot.k, on && reached > 0.6 ? 1 : 0, 6, dt); hot.h = D(hot.h, hot.over ? 1 : 0, 8, dt);
    const c = core.current.material.color.copy(TEAL_GLOW).multiplyScalar(0.25 + reached * 0.75 + hot.h * 0.5).lerp(AMBER_GLOW, hot.k);
    ring.current.material.color.copy(c); ring.current.scale.setScalar(1 + hot.k * 0.22 + hot.h * 0.1); ring.current.rotation.z = t * 0.3;
    halo.current.material.color.set(hot.k > 0.4 ? "#ff9a1f" : "#33c2cc"); halo.current.material.opacity = (0.15 + reached * 0.3 + hot.k * 0.5) * w;
    label.current.material.opacity = w; face0.current.material.opacity = w * 0.9;
    if (card.current) {
      card.current.position.y = -1.85 + Math.sin(t * 0.6) * 0.04 - (1 - w) * 1.5; card.current.rotation.set(-sceneState.py * 0.05, -0.12 + sceneState.px * 0.08, 0);
      uniforms.show.value = w; uniforms.hover.value = hot.h; uniforms.flash.value = hot.k * 0.55; uniforms.sweep.value = Math.sin(t * 0.4) * 0.5; txt.current.material.opacity = w;
    }
    if (on) sceneState.point = ring.current.getWorldPosition(world);
  });
  const press = {
    onPointerOver: (e) => { if (weight(3) < 0.7 || !onGlass(e)) return; e.stopPropagation(); hot.over = true; document.body.style.cursor = "pointer"; },
    onPointerOut: () => { hot.over = false; document.body.style.cursor = ""; },
    onClick: (e) => { if (weight(3) < 0.7 || !onGlass(e)) return; e.stopPropagation(); setStage({ year: getStage().year === i ? -1 : i }); },
  };
  return (
    <group position={p} scale={L.s} {...press}>
      <mesh ref={ring}><torusGeometry args={[0.46, 0.02, 10, 72, Math.PI * 1.82]} /><meshBasicMaterial color={TEAL_GLOW} toneMapped={false} /></mesh>
      <mesh visible={false}><circleGeometry args={[0.8, 20]} /></mesh>
      <mesh ref={core} position={[0, -0.46, 0]}><sphereGeometry args={[0.06, 16, 16]} /><meshBasicMaterial color={TEAL_GLOW} toneMapped={false} /></mesh>
      {/* a dark face inside the ring: the stream runs behind the year, not through it */}
      <mesh ref={face0} renderOrder={4} raycast={() => null}><circleGeometry args={[0.44, 48]} /><meshBasicMaterial color="#04161b" transparent depthTest={false} depthWrite={false} toneMapped={false} /></mesh>
      <sprite ref={label} renderOrder={5} scale={[1.0, 0.375, 1]} position={[0, 0.01, 0.1]} raycast={() => null}><spriteMaterial map={year} transparent depthTest={false} depthWrite={false} toneMapped={false} /></sprite>
      <group ref={halo0(halo)}><Halo color="#33c2cc" size={2.4} opacity={0.3} position={[0, 0, -0.1]} /></group>
      {L.cards && (
        <group ref={card} position={[0.05, -1.85, 0.45]}>
          <Slab w={W} h={H} depth={0.11} uniforms={uniforms}><mesh ref={txt} renderOrder={3} position={[0, 0, 0.08]} raycast={() => null}><planeGeometry args={[W, H]} /><meshBasicMaterial map={face} transparent depthWrite={false} toneMapped={false} /></mesh></Slab>
        </group>
      )}
    </group>
  );
}
const halo0 = (ref) => (g) => { ref.current = g?.children[0] ?? null; };

export default function TimelineStage({ isMobile }) {
  const L = isMobile ? MOBILE : DESKTOP;
  const front = useMemo(() => ({ v: 0 }), []);
  // scrolling carries the light along; choosing a year sends it straight there
  const drive = (u, _, dt) => {
    const y = getStage().year, aim = y >= 0 ? curveAt(L, y) : 0.2 + sceneState.hold * 0.8;
    front.v = THREE.MathUtils.damp(front.v, sceneState.t > 2.5 ? aim : 0, y >= 0 ? 3.4 : 2.2, dt);
    u.front.value = front.v; u.amber.value = THREE.MathUtils.damp(u.amber.value, y >= 0 ? 1 : 0, 6, dt); u.gain.value = weight(3) * 1.15;
  };
  return (
    <group>
      <Stream points={L.path} strands={7} spread={0.42} radius={0.017} speed={0.16} drive={drive} />
      {experiences.map((e, i) => { const p = L.path[L.first + i]; return <Stop key={e.date} i={i} p={[p[0], p[1] + 0.46, p[2]]} L={L} front={front} />; })}
    </group>
  );
}
