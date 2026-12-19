import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { LiveFiber, Slab } from "./Glass";
import { NODES, drawIcon } from "../lib/icons";
import { featuredProjects } from "../constants";
import { caseRect, setStage, useStage } from "../lib/stage";
import { CORE, DISPLAY, MONO, TEAL_GLOW, faceUniforms, feed, power, traffic, onGlass, sceneState, shade, smooth, useCanvasTexture, weight, wrapText } from "./shared";

const W = 4.1, H = 2.9;
// an arc around him: one screen at each side, the middle one closest
const DESKTOP = [{ p: [-7.0, 6.6, 10.6], r: 0.24, s: 0.95 }, { p: [1.0, 8.1, 9.2], r: -0.04, s: 1.04 }, { p: [5.4, 6.2, 10.4], r: -0.34, s: 0.9 }];
const MOBILE = [{ p: [-5.15, 10.2, 10.8], r: 0.2, s: 0.82 }, { p: [-1.25, 9.5, 11.1], r: -0.2, s: 0.82 }, { p: [-1.45, 2.1, 13.6], r: -0.16, s: 0.82 }];
const ART = ["workflow", "face", "utensils"];

function Screen({ i, at, small, live, flow }) {
  const g = useRef(), [hover, setHover] = useState(false), open = useStage("project") === i;
  const item = featuredProjects[i];
  const paint = useMemo(() => (c, w, h) => {
    const x = 70;
    // project mark, drawn as light inside the glass
    shade(c, w, h, 0.74);
    c.globalAlpha = 0.5; c.strokeStyle = "#33c2cc"; c.lineWidth = 2;
    [150, 205, 262].forEach((r, k) => { c.setLineDash([3 + k * 5, 13]); c.beginPath(); c.arc(w - 235, 250, r, 0, 7); c.stroke(); });
    c.setLineDash([]); c.globalAlpha = 1;
    drawIcon(c, NODES[ART[i]], w - 235 - 100, 150, 200, "#8eeef4", 1.1);
    c.fillStyle = "#f4fbfc"; c.font = `600 ${small ? 112 : 88}px ${DISPLAY}`;
    const rows = wrapText(c, item.title.replace(" System", ""), x, 160, small ? 620 : 560, small ? 112 : 88, 2);
    if (!small) {
      c.font = `500 30px ${MONO}`; c.fillStyle = "#7fe3ea"; c.fillText((i ? item.status : "Flagship").replace("6-week university team", "University team"), x, 160 + rows * 88 - 22);
      c.font = `400 41px ${DISPLAY}`; c.fillStyle = "#d3e3e6"; wrapText(c, i ? item.summary : "A personal assistant that runs local-first and asks for your approval.", x, 160 + rows * 88 + 50, 590, 52, 4);
    }
    c.font = `600 ${small ? 62 : 42}px ${DISPLAY}`; c.fillStyle = "#63e4ec"; c.fillText("View case  →", x, h - 70);
  }, [i, item, small]);
  const tex = useCanvasTexture(1024, 724, paint);
  const uniforms = useMemo(() => faceUniforms(W, H), []);
  const m = useMemo(() => ({ k: 0, pos: new THREE.Vector3(), q: new THREE.Quaternion(), q0: new THREE.Quaternion(), e: new THREE.Euler(), inv: new THREE.Matrix4(), s: new THREE.Vector3(), home: new THREE.Vector3(), f: new THREE.Vector3() }), []);
  const art = useRef();
  useEffect(() => () => { sceneState.focus = null; }, []);
  useFrame(({ clock, camera, size }, dt) => {
    const o = g.current, t = clock.elapsedTime + i * 2.1, D = THREE.MathUtils.damp, w = power(2);
    m.k = D(m.k, open ? 1 : 0, open ? 3.6 : 4.6, dt);
    const k = smooth(m.k);
    m.home.set(at.p[0], at.p[1] + Math.sin(t * 0.6) * 0.07, at.p[2] + (hover && !open ? 0.45 : 0));
    m.q0.setFromEuler(m.e.set(-sceneState.py * 0.05, at.r + sceneState.px * 0.08, 0));
    o.position.lerp(m.home, 1 - Math.exp(-9 * dt));
    if (k < 0.001) { o.quaternion.copy(m.q0); o.scale.setScalar(at.s); o.position.copy(m.home); } else {
      // fly to the place the page keeps free for the case study, and fit it exactly
      const r = caseRect.current ?? { x: size.width * 0.5, y: size.height * 0.5, w: size.width * 0.6, h: size.height * 0.7 }, dist = 8, unit = (2 * dist * Math.tan((camera.fov * Math.PI) / 360)) / size.height;
      m.inv.copy(o.parent.matrixWorld).invert();
      m.pos.set((r.x - size.width / 2) * unit, (size.height / 2 - r.y) * unit, -dist).applyMatrix4(camera.matrixWorld).applyMatrix4(m.inv);
      m.q.setFromRotationMatrix(m.inv).multiply(camera.quaternion);
      const ps = o.parent.matrixWorld.getMaxScaleOnAxis();
      o.position.copy(m.home).lerp(m.pos, k); o.quaternion.copy(m.q0).slerp(m.q, k);
      o.scale.set(THREE.MathUtils.lerp(at.s, (r.w * unit) / W / ps, k), THREE.MathUtils.lerp(at.s, (r.h * unit) / H / ps, k), THREE.MathUtils.lerp(at.s, 1, k));
    }
    uniforms.size.value.set(W * o.scale.x, H * o.scale.y).divideScalar(Math.max(o.scale.x, o.scale.y)).multiplyScalar(k > 0.001 ? 1.35 : 1);
    if (k <= 0.001) uniforms.size.value.set(W, H);
    uniforms.hover.value = D(uniforms.hover.value, hover || open ? 1 : 0, 6, dt);
    uniforms.sweep.value = o.rotation.y * 1.6 + Math.sin(t * 0.35) * 0.4;
    art.current.material.opacity = Math.max(0, 1 - k * 2.4) * weight(2);
    uniforms.show.value = w * (1 + (flow.target === i ? flow.lit : 0) * 0.8);
    o.getWorldPosition(live);
    if (open) sceneState.point = live;
    else if (hover) sceneState.focus = live;
  });
  return (
    <group ref={g} position={at.p}
      onPointerOver={(e) => { if (weight(2) < 0.7 || !onGlass(e)) return; e.stopPropagation(); setHover(true); document.body.style.cursor = "pointer"; }}
      onPointerOut={() => { setHover(false); sceneState.focus = null; document.body.style.cursor = ""; }}
      onClick={(e) => { if (weight(2) < 0.7 || !onGlass(e)) return; e.stopPropagation(); setStage({ project: i }); }}>
      <Slab chapter={2} w={W} h={H} uniforms={uniforms}>
        <mesh ref={art} renderOrder={3} position={[0, 0, 0.1]} raycast={() => null}>
          <planeGeometry args={[W, H]} />
          <meshBasicMaterial map={tex} transparent toneMapped={false} depthWrite={false} />
        </mesh>
      </Slab>
    </group>
  );
}

// Projects: three clear screens in an arc in front of the core, wired to it and to each other. He only gestures.
export default function ProjectsStage({ isMobile }) {
  const at = isMobile ? MOBILE : DESKTOP, open = useStage("project");
  const live = useMemo(() => featuredProjects.map(() => new THREE.Vector3()), []), flow = useMemo(() => ({ target: 0, lit: 0, head: () => -9, from: 0 }), []);
  // a choice starts a round of its own: the other two report, the core works, the signal leaves for the chosen screen
  useFrame(({ clock }) => {
    const t = clock.elapsedTime; if (flow.open !== open) { flow.open = open; flow.from = t - (open >= 0 ? 1.6 : 0); }
    Object.assign(flow, traffic(t - flow.from, 3, open)); if (Math.round(sceneState.t) === 2) sceneState.energy = flow.energy;
  }, -1);
  return (
    <group>
      {featuredProjects.map((p, i) => <Screen key={p.id} i={i} at={at[i]} small={isMobile} live={live[i]} flow={flow} />)}
      {live.map((v, i) => <LiveFiber key={i} from={v} to={CORE} lift={[0.6, 0.2, 0.6][i]} back={0} width={0.24} drive={(u) => feed(u, flow, i, 2)} />)}
      {[[0, 1], [1, 2]].map(([a, b]) => <LiveFiber key={`${a}${b}`} from={live[a]} to={live[b]} lift={0.9} back={0.6} drive={(u) => { u.tint.value.copy(TEAL_GLOW).multiplyScalar(open >= 0 ? 0 : 0.6 * weight(2)); }} />)}
    </group>
  );
}
