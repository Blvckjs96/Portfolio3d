import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Core } from "./HeroStage";
import { LiveFiber, Slab } from "./Glass";
import { Rings } from "./Hall";
import { NODES, drawIcon } from "../lib/icons";
import { AMBER_GLOW, DISPLAY, MONO, TEAL_GLOW, clamp01, faceUniforms, sceneState, shade, useCanvasTexture, weight } from "./shared";

const DESKTOP = { gate: [3.8, 6.7, 0.4], s: 1, core: [4.1, 2.9, -0.4], cs: 0.95, end: [10.5, 5.2, -1] };
const MOBILE = { gate: [2.5, 8.2, -0.4], s: 0.9, core: [2.7, 3.0, 0.6], cs: 0.75, end: [2.7, -0.5, 2.5] };
const W = 1.9, H = 2.3;

// Contact: a message reaches the checkpoint, waits for his open hand, and only then runs on into the form.
export default function SignalStage({ isMobile }) {
  const L = isMobile ? MOBILE : DESKTOP, gate = useRef(), txt = useRef(), core = useRef(), end = useRef();
  const face = useCanvasTexture(570, 690, useMemo(() => (c, w, h) => {
    shade(c, w, h, 0.9);
    drawIcon(c, NODES.security, w / 2 - 92, 92, 184, "#ffd08a", 1.35);
    c.textAlign = "center"; c.fillStyle = "#fff3dd"; c.font = `600 66px ${DISPLAY}`; c.fillText("Checkpoint", w / 2, 400);
    c.font = `500 40px ${MONO}`; c.fillStyle = "#ffd9a3"; c.fillText("I approve,", w / 2, 500); c.fillText("then it acts.", w / 2, 556);
  }, []));
  const uniforms = useMemo(() => faceUniforms(W, H), []);
  const at = useMemo(() => ({ gate: new THREE.Vector3(), core: new THREE.Vector3(), end: new THREE.Vector3() }), []);
  const { handL } = sceneState;
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime, w = weight(4);
    gate.current.position.set(L.gate[0], L.gate[1] + Math.sin(t * 0.6) * 0.07, L.gate[2]); gate.current.rotation.set(-sceneState.py * 0.05, -0.2 + sceneState.px * 0.08, 0); gate.current.scale.setScalar(L.s * (0.4 + 0.6 * w));
    uniforms.show.value = w; uniforms.flash.value = THREE.MathUtils.damp(uniforms.flash.value, (0.28 + sceneState.flash) * w, 8, dt); uniforms.sweep.value = Math.sin(t * 0.4) * 0.5; txt.current.material.opacity = w;
    gate.current.getWorldPosition(at.gate); core.current.getWorldPosition(at.core); end.current.getWorldPosition(at.end);
  });
  const a = () => sceneState.approve;
  return (
    <group>
      <group ref={gate} position={L.gate}>
        <Slab w={W} h={H} uniforms={uniforms}><mesh ref={txt} renderOrder={3} position={[0, 0, 0.1]} raycast={() => null}><planeGeometry args={[W, H]} /><meshBasicMaterial map={face} transparent depthWrite={false} toneMapped={false} /></mesh></Slab>
      </group>
      <group position={L.core}><group ref={core}><Core position={[0, 0, 0]} scale={L.cs} /></group></group>
      <group ref={end} position={L.end} />
      <Rings position={[L.core[0], 0.03, L.core[2]]} size={6} gain={1.2} />
      {[0, 1, 2].map((k) => (
        <LiveFiber key={k} from={handL} to={at.gate} lift={0.25 + k * 0.22} back={k * 0.2} phase={k * 0.3} width={0.24} color={AMBER_GLOW}
          drive={(u) => { u.boost.value = sceneState.flash * 1.5; u.tint.value.copy(AMBER_GLOW).multiplyScalar((k ? 0.28 : 0.6) * weight(4)); }} />
      ))}
      {[at.core, at.end].map((to, n) => [0, 1, 2].map((k) => (
        <LiveFiber key={`${n}${k}`} from={n ? at.core : at.gate} to={to} lift={(n ? -0.6 : 0.5) + k * 0.35} back={k * 0.3} phase={k * 0.35 + n} width={0.24}
          drive={(u) => { const go = a() >= 0 ? clamp01((a() - 0.45 - n * 0.2) * 4) * (1 - a()) * 4 : 0; u.boost.value = go; u.tint.value.copy(TEAL_GLOW).multiplyScalar((k ? 0.35 : 0.75) * weight(4)); }} />
      )))}
    </group>
  );
}
