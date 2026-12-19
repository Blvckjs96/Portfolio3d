import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { LiveFiber, Slab } from "./Glass";
import { NODES, drawIcon } from "../lib/icons";
import { AMBER_GLOW, CORE, DISPLAY, MONO, TEAL_GLOW, clamp01, faceUniforms, power, sceneState, shade, useCanvasTexture, weight } from "./shared";

const DESKTOP = { gate: [0.1, 7.0, 10.5], s: 1, form: [5.6, 5.0, 12.5] };
const MOBILE = { gate: [-0.9, 8.0, 11], s: 0.86, form: [-2.7, 0.6, 15] };
const W = 1.9, H = 2.3;

// Contact: the message leaves the form, stops at the checkpoint, turns amber there while he says yes, and only then reaches the core.
// Until the server has accepted a message the checkpoint is a quiet teal like everything else.
export default function SignalStage({ isMobile }) {
  const L = isMobile ? MOBILE : DESKTOP, gate = useRef(), txt = useRef(), form = useRef();
  const face = useCanvasTexture(570, 690, useMemo(() => (c, w, h) => {
    shade(c, w, h, 0.9);
    drawIcon(c, NODES.security, w / 2 - 92, 92, 184, "#ffffff", 1.35);
    c.textAlign = "center"; c.fillStyle = "#ffffff"; c.font = `600 66px ${DISPLAY}`; c.fillText("Checkpoint", w / 2, 400);
    c.font = `500 40px ${MONO}`; c.fillText("I approve,", w / 2, 500); c.fillText("then it acts.", w / 2, 556);
  }, []));
  const uniforms = useMemo(() => faceUniforms(W, H), []);
  const at = useMemo(() => ({ gate: new THREE.Vector3(), form: new THREE.Vector3(), calm: new THREE.Color("#b9f4f7"), warm: new THREE.Color("#ffc46b"), k: 0 }), []);
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime, w = power(4), a = sceneState.approve;
    at.k = THREE.MathUtils.damp(at.k, a > 0.2 && a < 0.8 ? 1 : 0, 6, dt);
    gate.current.position.y = L.gate[1] + Math.sin(t * 0.6) * 0.07; gate.current.rotation.set(-sceneState.py * 0.05, -0.12 + sceneState.px * 0.08, 0);
    uniforms.show.value = w; uniforms.flash.value = at.k * 1.5; uniforms.sweep.value = Math.sin(t * 0.4) * 0.5; txt.current.material.color.copy(at.calm).lerp(at.warm, at.k); txt.current.material.opacity = weight(4);
    gate.current.getWorldPosition(at.gate); form.current.getWorldPosition(at.form);
    if (Math.round(sceneState.t) === 4) sceneState.energy = a >= 0 ? clamp01((a - 0.62) * 5) * clamp01((1 - a) * 5) : 0.12 + 0.1 * Math.sin(t * 0.8);
  });
  return (
    <group>
      <group ref={gate} position={L.gate} scale={L.s}>
        <Slab chapter={4} w={W} h={H} uniforms={uniforms}><mesh ref={txt} renderOrder={3} position={[0, 0, 0.1]} raycast={() => null}><planeGeometry args={[W, H]} /><meshBasicMaterial map={face} transparent depthWrite={false} toneMapped={false} /></mesh></Slab>
      </group>
      <group ref={form} position={L.form} />
      {[0, 1, 2].map((k) => <LiveFiber key={k} from={at.form} to={at.gate} lift={0.3 + k * 0.3} back={k * 0.2} width={0.24} drive={(u) => { const a = sceneState.approve; u.head.value = a >= 0 ? a / 0.22 - k * 0.1 : -9; u.tint.value.copy(TEAL_GLOW).multiplyScalar((k ? 0.4 : 0.8) * weight(4)); }} />)}
      {[0, 1, 2].map((k) => <LiveFiber key={`c${k}`} from={at.gate} to={CORE} lift={0.2 + k * 0.4} back={k * 0.3} width={0.24} drive={(u) => { const a = sceneState.approve; u.head.value = a >= 0 ? (a - 0.45) / 0.2 - k * 0.1 : -9; u.tint.value.copy(TEAL_GLOW).lerp(AMBER_GLOW, a >= 0 && a < 0.66 ? at.k : 0).multiplyScalar((k ? 0.4 : 0.8) * weight(4)); }} />)}
    </group>
  );
}
