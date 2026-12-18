import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { AMBER_GLOW, TEAL_GLOW, clamp01, sceneState } from "./shared";

useGLTF.setDecoderPath("/draco/");

const V = THREE.Vector3, Q = THREE.Quaternion;
const NAMES = ["hips", "spine", "chest", "neck", "head", "eyeL", "eyeR", "clavL", "clavR", "upperArmL", "upperArmR", "forearmL", "forearmR", "handL", "handR", "fingersL", "fingersR"];
const PARENT = { spine: "hips", chest: "spine", neck: "chest", head: "neck", eyeL: "head", eyeR: "head", clavL: "chest", clavR: "chest", upperArmL: "clavL", upperArmR: "clavR", forearmL: "upperArmL", forearmR: "upperArmR", handL: "forearmL", handR: "forearmR" };
const AIM = { upperArmL: "forearmL", upperArmR: "forearmR", forearmL: "handL", forearmR: "handR", handL: "fingersL", handR: "fingersR" };
const AX = { x: new V(1, 0, 0), y: new V(0, 1, 0), z: new V(0, 0, 1) };
const rot = (a, ang) => new Q().setFromAxisAngle(AX[a], ang);

// clay look on top of the exported materials: soft sheen as cheap subsurface, glossy eyes and glasses
const LOOK = {
  skin: { roughness: 0.5, sheen: 1, sheenColor: "#ff9a78", sheenRoughness: 0.45, clearcoat: 0.12, clearcoatRoughness: 0.6, emissive: "#40180c", emissiveIntensity: 0.18 },
  hair: { roughness: 0.42, sheen: 0.7, sheenColor: "#ff8a5a", sheenRoughness: 0.4, clearcoat: 0.2 },
  cream: { roughness: 0.82, sheen: 1, sheenColor: "#fff4e0", sheenRoughness: 0.6 },
  navy: { roughness: 0.78, sheen: 0.8, sheenColor: "#6f8ccf", sheenRoughness: 0.6 },
  trousers: { roughness: 0.82, sheen: 0.8, sheenColor: "#5d74a8", sheenRoughness: 0.6 },
  shoes: { roughness: 0.4, clearcoat: 0.3 },
  glasses: { roughness: 0.18, metalness: 0.35, clearcoat: 1 },
  sclera: { roughness: 0.1, clearcoat: 1 },
  iris: { roughness: 0.05, clearcoat: 1 },
  mouth: { roughness: 0.5 },
  brow: { roughness: 0.55 },
};

function Jason({ position = [0, 0, 0], rotationY = 0, scale = 1 }) {
  const { scene: src } = useGLTF("/models/jason.glb");
  const scene = useMemo(() => clone(src), [src]);
  const group = useRef();
  const rig = useRef(null);
  const orb = useRef(), orbMat = useRef(), orbLight = useRef();

  // ---- one-time rig setup: rest poses in scene space, eyelids, materials ----------------------
  useEffect(() => {
    scene.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(scene.matrixWorld).invert();
    const bones = {}, restQ = {}, restP = {}, cur = {};
    NAMES.forEach((n) => {
      const b = scene.getObjectByName(n);
      const m = new THREE.Matrix4().multiplyMatrices(inv, b.matrixWorld);
      const p = new V(), q = new Q(), s = new V();
      m.decompose(p, q, s);
      bones[n] = b; restP[n] = p; restQ[n] = q; cur[n] = q.clone();
    });
    const restDir = {};
    Object.entries(AIM).forEach(([n, c]) => (restDir[n] = restP[c].clone().sub(restP[n]).normalize()));

    const mats = {};
    scene.traverse((o) => {
      if (!o.isMesh) return;
      o.frustumCulled = false;
      const nm = o.material.name;
      if (!mats[nm]) {
        const look = LOOK[nm] || {};
        mats[nm] = new THREE.MeshPhysicalMaterial({ color: o.material.color, ...look });
      }
      o.material = mats[nm];
    });

    // eyelids: skin-coloured shells that slide down over each eye, children of the head bone
    const headQ = restQ.head, sceneQ = new Q();
    scene.getWorldQuaternion(sceneQ);
    const lidQ = new Q().copy(headQ).invert(); // keep lid axes = scene axes while following the head
    const lids = [];
    [-1, 1].forEach((sx) => {
      const eye = restP[sx > 0 ? "eyeL" : "eyeR"];
      const r = 0.0165;
      const lid = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14).translate(0, -r, 0), mats.skin);
      const local = eye.clone().add(new V(0, r, 0)).sub(restP.head).applyQuaternion(lidQ); // head-bone space
      lid.position.copy(local);
      lid.quaternion.copy(lidQ);
      lid.scale.y = 0.001;
      lid.visible = false;
      bones.head.add(lid);
      lids.push(lid);
    });
    rig.current = { bones, restQ, restP, restDir, cur, lids, blinkAt: 2.5, blinkStart: -1, approveAt: 5 };
  }, [scene]);

  const tmp = useMemo(() => ({ q: new Q(), q2: new Q(), v: new V(), v2: new V(), v3: new V(), v4: new V(), p: new V(), look: new V(), d: new V() }), []);

  useFrame((state) => {
    const R = rig.current;
    if (!R || sceneState.t > 1.4) return;
    const { bones, restQ, restP, restDir, cur, lids } = R;
    const t = state.clock.elapsedTime;
    const { q, q2, v, v2, v3, v4, p, look, d } = tmp;
    scene.updateMatrixWorld(true);

    const drive = (name, desired) => {
      const par = PARENT[name];
      q.copy(par ? cur[par] : restQ[name]).invert().multiply(desired); // local = parentRoot^-1 * desired
      bones[name].quaternion.copy(q);
      cur[name].copy(desired);
    };
    NAMES.forEach((n) => cur[n].copy(restQ[n]));

    // ---- approval cycle: propose -> nod -> amber decision. Nothing to press. -----------------
    const a = sceneState.approve;
    if (t > R.approveAt && a < 0 && sceneState.t < 0.8 && !document.hidden) { sceneState.approve = 0; R.approveAt = t + 9; }
    const nod = a > 0.12 && a < 0.5 ? Math.sin(((a - 0.12) / 0.38) * Math.PI) : 0;
    const flash = a >= 0 ? Math.sin(Math.min(1, a) * Math.PI) : 0;

    // ---- where he looks: pointer, or the panel being hovered ---------------------------------
    const focus = sceneState.focus;
    if (focus) look.copy(focus);
    else { look.set(state.pointer.x, state.pointer.y, 0.5).unproject(state.camera).sub(state.camera.position).normalize().multiplyScalar(9).add(state.camera.position); }
    scene.worldToLocal(look);
    d.copy(look).sub(restP.head);
    const yaw = Math.max(-0.75, Math.min(0.75, Math.atan2(d.x, d.z)));
    const pitch = Math.max(-0.4, Math.min(0.4, Math.atan2(d.y, Math.hypot(d.x, d.z))));

    // ---- breathing + weight shift ------------------------------------------------------------
    const br = Math.sin(t * 1.5) * 0.5 + 0.5;
    drive("spine", q2.copy(rot("y", Math.sin(t * 0.37) * 0.03)).multiply(rot("x", br * 0.012)).multiply(restQ.spine).clone());
    drive("chest", rot("y", yaw * 0.18).multiply(rot("x", br * 0.02 - 0.01)).multiply(restQ.chest).clone());
    drive("neck", rot("y", yaw * 0.28).multiply(rot("x", -pitch * 0.2)).multiply(restQ.neck).clone());
    drive("head", rot("y", yaw * 0.55).multiply(rot("x", -pitch * 0.5 + nod * 0.2)).multiply(restQ.head).clone());
    ["L", "R"].forEach((s) => drive("clav" + s, rot("z", (s === "L" ? 1 : -1) * br * 0.02).multiply(restQ["clav" + s]).clone()));

    // ---- blink --------------------------------------------------------------------------------
    if (R.blinkStart < 0 && t > R.blinkAt) { R.blinkStart = t; R.blinkAt = t + 2.4 + Math.random() * 3.2; }
    let lid = 0;
    if (R.blinkStart >= 0) {
      const k = (t - R.blinkStart) / 0.16;
      if (k >= 1) R.blinkStart = -1; else lid = Math.sin(k * Math.PI);
    }
    lids.forEach((l) => { l.visible = lid > 0.04; l.scale.y = Math.max(0.001, lid); });

    // ---- arms: two-bone IK toward gesture targets (scene space: x = his left, y up, z = facing)
    const sweep = clamp01(sceneState.t * 3);
    const arm = (s, target, pole, rollHand = 0) => {
      const U = "upperArm" + s, F = "forearm" + s, H = "hand" + s;
      v.copy(restP[U]); v.y += br * 0.004;                                   // shoulder
      const L1 = restP[F].distanceTo(restP[U]), L2 = restP[H].distanceTo(restP[F]);
      d.copy(target).sub(v);
      const dist = Math.max(0.12, Math.min((L1 + L2) * 0.985, d.length()));
      d.normalize();
      const along = (L1 * L1 - L2 * L2 + dist * dist) / (2 * dist);
      const h = Math.sqrt(Math.max(0, L1 * L1 - along * along));
      v2.copy(pole).addScaledVector(d, -pole.dot(d)).normalize();         // elbow bend direction
      v3.copy(v).addScaledVector(d, along).addScaledVector(v2, h);       // elbow
      v4.copy(v).addScaledVector(d, dist);                               // wrist
      p.copy(v3).sub(v).normalize();
      drive(U, new Q().setFromUnitVectors(restDir[U], p).multiply(restQ[U]));
      p.copy(v4).sub(v3).normalize();
      const f = new Q().setFromUnitVectors(restDir[F], p);
      f.premultiply(new Q().setFromAxisAngle(p, rollHand * 0.6)).multiply(restQ[F]);
      drive(F, f);
      const hq = new Q().setFromUnitVectors(restDir[H], p).premultiply(new Q().setFromAxisAngle(p, rollHand * 0.4)).multiply(restQ[H]);
      drive(H, hq);
      return v4.clone();
    };
    // his left hand conducts: slow figure of eight, points at the hovered panel, presents on scroll
    const S = restP.upperArmL;
    const idleL = new V(S.x + 0.30 + Math.sin(t * 1.1) * 0.05, S.y - 0.12 + Math.sin(t * 1.7 + 1) * 0.05, S.z + 0.34 + Math.cos(t * 1.1) * 0.05);
    const presentL = new V(S.x + 0.50, S.y + 0.14, S.z + 0.16);
    const targetL = idleL.lerp(presentL, sweep * 0.8);
    if (focus) { const dirF = look.clone().sub(S).normalize(); targetL.copy(S).addScaledVector(dirF, 0.5); }
    arm("L", targetL, new V(0.5, -0.9, -0.2));
    // right hand: raised palm that holds the decision light
    const SR = restP.upperArmR;
    const targetR = new V(SR.x - 0.20 + Math.sin(t * 1.3) * 0.02, SR.y - 0.02 + Math.sin(t * 1.9) * 0.025 + flash * 0.10, SR.z + 0.33);
    const wrist = arm("R", targetR, new V(-0.5, -0.9, -0.1), 1.6);

    // ---- decision light: teal while proposing, amber only at the moment of approval -------------
    if (orb.current) {
      orb.current.position.copy(wrist).add(new V(-0.012, 0.085 + flash * 0.02, 0.03));
      const s = 0.032 * (1 + flash * 0.9);
      orb.current.scale.setScalar(s / 0.032);
      orbMat.current.color.copy(TEAL_GLOW).lerp(AMBER_GLOW, flash).multiplyScalar(1.6 + flash * 2.6);
      orbLight.current.intensity = flash * 2.4;
    }
  });

  return (
    <group ref={group} position={position} rotation={[0, rotationY, 0]} scale={scale}
      onClick={(e) => { e.stopPropagation(); if (sceneState.approve < 0) sceneState.approve = 0; }}>
      <primitive object={scene} />
      <mesh ref={orb}>
        <sphereGeometry args={[0.032, 20, 20]} />
        <meshBasicMaterial ref={orbMat} color={TEAL_GLOW} toneMapped={false} />
        <pointLight ref={orbLight} color="#f5a524" distance={1.6} decay={2} intensity={0} />
      </mesh>
    </group>
  );
}

useGLTF.preload("/models/jason.glb");
export default Jason;
