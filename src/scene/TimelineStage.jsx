import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { LiveFiber, Slab } from "./Glass";
import { experiences } from "../constants";
import { expCard, getStage, setStage } from "../lib/stage";
import { AZ, STAND, BOX, CORE, DISPLAY, MONO, TEAL_GLOW, clamp01, faceUniforms, onGlass, phone, power, sceneState, shade, smooth, useCanvasTexture, weight, wrapText, TEXT } from "./shared";

// Every year has a seat of its own in a row over the core and always goes back to it. The chosen one comes forward beside him
// while the one before goes home; a sideways pull trades the two by hand. On a wide screen all of it happens behind his hands (he is at z = 12).
const DESKTOP = { w: 6.9, h: 4.3, text: 620, small: 0.74, big: 1.26, front: [0.95, 4.8, 10.2], seats: [[-6.3, 10.7, -5], [-1.1, 11.3, -6], [4.2, 11.3, -6], [9.4, 10.7, -5]] };
const MOBILE = { ...BOX, text: 360 }; // the way they go: framePhone

// The open box squares up to the lens: the glass is then a true rectangle on the screen, exactly as the words on it are.
const squareTo = ({ cam, look }) => { const x = cam[0] - look[0], z = cam[2] - look[2]; return [-Math.atan2(cam[1] - look[1], Math.hypot(x, z)), Math.atan2(x, z)]; };

function Box({ i, L, live, st }) {
  const item = experiences[i], g = useRef(), txt = useRef(), dark = useRef(), hot = useMemo(() => ({ h: 0, over: false, flash: 0 }), []), tall = L !== DESKTOP;
  const size = [1024, Math.round((1024 * L.h) / L.w)], back = useCanvasTexture(...size, useMemo(() => (c, w, h) => shade(c, w, h, 0.97, "9,36,44"), []));
  const face = useCanvasTexture(...size, useMemo(() => (c, w) => {
    const k = tall ? 1.35 : 1;
    c.font = `500 ${104 * k}px ${MONO}`; c.fillStyle = "#63e4ec"; c.fillText(item.year, 62, 170 * k);
    c.font = `600 ${76 * k}px ${DISPLAY}`; c.fillStyle = "#f4fbfc"; const n = wrapText(c, item.short, 62, 290 * k, w - 120, 80 * k, 3);
    c.font = `400 ${58 * k}px ${TEXT}`; c.fillStyle = "#b9e4e8"; wrapText(c, item.job, 62, (290 + n * 80 + 14) * k, w - 120, 62 * k, 2);
  }, [item, tall]));
  const uniforms = useMemo(() => faceUniforms(L.w, L.h), [L]), tmp = useMemo(() => ({ p: new THREE.Vector3(), q: new THREE.Vector3(), ...(!tall && { seat: new THREE.Vector3(...L.seats[i]), front: new THREE.Vector3(...L.front) }) }), [L, i, tall]);
  const square = useMemo(() => squareTo(STAND[tall ? "mobile" : "desktop"][3]), [tall]);
  useLayoutEffect(() => { g.current.traverse((o) => o.layers.set(1)); }, []); // like its glass: mirrored in the floor it looked like a second box
  useFrame(({ clock, camera, size }, dt) => {
    const t = clock.elapsedTime + i * 1.7, o = g.current, D = THREE.MathUtils.damp, w = power(3), n = st.n[i], near = smooth(clamp01(n)), bow = Math.sin(near * Math.PI);
    // forward and home on two different paths, so the two boxes that trade places pass each other and never cut through
    const side = st.year === i ? 1 : -1, pull = n > 0.5 ? expCard.drag * 1.6 * (L.big ?? 1) : 0;
    hot.x = D(hot.x ?? 0, pull, 14, dt);
    if (tall) { // a later year comes by the right edge, an earlier one by the left, and the one it replaces leaves by the other. The side is settled before it sets off
      if (near < 0.01 || near > 0.99 || !hot.way) hot.way = Math.sign(i - (i === st.year ? st.other : st.year)) || 1;
      o.scale.setScalar(phone.place(o.position, i, hot.way, near));
    } else { o.position.lerpVectors(tmp.seat, tmp.front, near); o.position.x += bow * side * 1.1; o.position.y += bow * (side > 0 ? -0.6 : 1.5); o.scale.setScalar(L.small + (L.big - L.small) * near); }
    o.position.x += hot.x; o.position.y += Math.sin(t * 0.6) * 0.05 * (1 - near * 0.7); hot.h = D(hot.h, hot.over ? 1 : 0, 8, dt);
    o.rotation.set(0.10 * (1 - near) + square[0] * near, (1 - near) * (1.5 - i) * 0.13 + square[1] * near, 0, "YXZ");
    // the light arrives, the rim lights up once: this is the one that was chosen
    hot.flash = D(hot.flash, 0, 2.2, dt); if (st.hit === i) { st.hit = -1; hot.flash = 1.3; }
    uniforms.show.value = w * (1 + near * 0.5 + hot.flash * 1.4); uniforms.hover.value = hot.h; uniforms.sweep.value = Math.sin(t * 0.35) * 0.5;
    txt.current.material.opacity = (1 - smooth(clamp01((near - 0.4) / 0.28))) * weight(3); dark.current.material.opacity = weight(3);
    o.getWorldPosition(live);
    if (st.year === i) sceneState.point = live;
    // the words of a box are real text: pinned to the glass, they travel and grow with it
    const el = expCard.els[i], on = smooth(clamp01((near - 0.62) / 0.26)) * clamp01(weight(3) * 4 - 3); if (!el) return;
    el.style.visibility = on > 0.01 ? "visible" : "hidden"; if (on <= 0.01) return;
    tmp.p.copy(live).project(camera); tmp.q.set((L.w * o.scale.x) / 2, 0, 0).applyQuaternion(camera.quaternion).add(live).project(camera);
    const k = ((tmp.q.x - tmp.p.x) * size.width) / L.text;
    el.style.opacity = on; el.style.transform = `translate(${((tmp.p.x + 1) / 2) * size.width}px, ${((1 - tmp.p.y) / 2) * size.height}px) scale(${k}) translate(-50%, -50%)`;
  });
  const ok = (e) => weight(3) > 0.7 && onGlass(e);
  return (
    <group ref={g}
      onPointerOver={(e) => { if (!ok(e)) return; e.stopPropagation(); hot.over = true; if (getStage().year !== i) document.body.style.cursor = "pointer"; }}
      onPointerOut={() => { hot.over = false; document.body.style.cursor = ""; }}
      onClick={(e) => { if (!ok(e) || e.delta > 8) return; e.stopPropagation(); setStage({ year: i }); }}>
      <Slab chapter={3} w={L.w} h={L.h} uniforms={uniforms}>
        <mesh ref={dark} renderOrder={2} position={[0, 0, 0.09]} raycast={() => null}><planeGeometry args={[L.w, L.h]} /><meshBasicMaterial map={back} transparent depthWrite={false} toneMapped={false} /></mesh>
        <mesh ref={txt} renderOrder={3} position={[0, 0, 0.1]} raycast={() => null}><planeGeometry args={[L.w, L.h]} /><meshBasicMaterial map={face} transparent depthWrite={false} toneMapped={false} /></mesh>
      </Slab>
    </group>
  );
}

export default function TimelineStage({ isMobile }) {
  const L = isMobile ? MOBILE : DESKTOP;
  const live = useMemo(() => experiences.map(() => new THREE.Vector3()), []), st = useMemo(() => ({ n: experiences.map((_, i) => (i ? 0 : 1)), v: experiences.map(() => 0), year: 0, other: 1, at: -9, hit: -1 }), []);
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime, { year } = getStage(), { drag } = expCard, next = year - Math.sign(drag);
    if (year !== st.year) { st.other = st.year; st.year = year; st.at = t; st.due = true; } else if (drag && experiences[next]) st.other = next;
    if (st.due && t - st.at > 0.75) { st.due = false; st.hit = year; }
    // how far forward each box is: a spring without bounce, so a change of mind half way is as smooth as a whole trip
    const share = experiences[next] ? Math.min(0.75, Math.abs(drag) * 0.6) : Math.min(0.15, Math.abs(drag) * 0.15), h = Math.min(dt, 0.05) / 3;
    st.n.forEach((_, i) => { const want = i === year ? 1 - share : i === next && drag ? share : 0, w = drag ? 11 : want ? 5.2 : 6.4; for (let k = 0; k < 3; k++) { st.v[i] += ((want - st.n[i]) * w * w - 2 * w * st.v[i]) * h; st.n[i] += st.v[i] * h; } });
    if (sceneState.here === 3) sceneState.energy = Math.max(0.15, 1 - Math.abs(t - st.at - 0.35) * 1.6);
  }, -1);
  return (
    <group>
      {experiences.map((e, i) => <Box key={e.date} i={i} L={L} live={live[i]} st={st} />)}
      <group rotation={[0, -AZ[3], 0]}>
        {live.map((v, i) => <LiveFiber key={i} from={CORE} to={v} lift={i === 0 ? 0.5 : 1} back={0} width={0.28} drive={(u, clock) => {
          const s = clock.elapsedTime - st.at, mine = st.year === i; // the chosen one gets its light at once, then a slow pulse keeps it fed
          u.head.value = mine ? (s < 1.4 ? (s - 0.05) / 0.7 : (s % 4) / 1.5) : -9; u.boost.value = mine ? 1.4 : 0; u.tint.value.copy(TEAL_GLOW).multiplyScalar((mine ? 1 : 0.55) * weight(3));
        }} />)}
        {live.slice(1).map((v, i) => <LiveFiber key={`r${i}`} from={live[i]} to={v} lift={0.9} back={0} width={0.2} drive={(u) => { u.tint.value.copy(TEAL_GLOW).multiplyScalar(0.6 * weight(3) * (isMobile ? clamp01(1 - 3 * Math.max(st.n[i], st.n[i + 1])) : 1)); }} />)} {/* on a phone the line to the open box would cross him */}
      </group>
    </group>
  );
}
