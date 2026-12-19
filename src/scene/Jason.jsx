import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { KTX2Loader } from "three/examples/jsm/loaders/KTX2Loader.js";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { AMBER, clamp01, glow, sceneState } from "./shared";
import Halo from "./Halo";

const ktx2 = new KTX2Loader().setTranscoderPath("/basis/");

const DECISION = glow("#ff9a24", 5);
const V = THREE.Vector3, Q = THREE.Quaternion;
const NAMES = ["hips", "spine", "chest", "neck", "head", "eyeL", "eyeR", "clavL", "clavR", "upperArmL", "upperArmR", "forearmL", "forearmR", "handL", "handR", "fingersL", "fingersR"];
const PARENT = { spine: "hips", chest: "spine", neck: "chest", head: "neck", eyeL: "head", eyeR: "head", clavL: "chest", clavR: "chest", upperArmL: "clavL", upperArmR: "clavR", forearmL: "upperArmL", forearmR: "upperArmR", handL: "forearmL", handR: "forearmR" };
const AIM = { upperArmL: "forearmL", upperArmR: "forearmR", forearmL: "handL", forearmR: "handR", handL: "fingersL", handR: "fingersR" };
const AX = { x: new V(1, 0, 0), y: new V(0, 1, 0), z: new V(0, 0, 1) };
const basis = (dir, normal) => {
  const y = dir.clone().normalize(), z = normal.clone().projectOnPlane(y).normalize();
  return new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z));
};
const rot = (a, ang) => new Q().setFromAxisAngle(AX[a], ang);

// clay response per region; colour, folds and occlusion come from the baked textures in the GLB
const LOOK = {
  skin: { roughness: 0.52, sheen: 1, sheenColor: "#ff9a78", sheenRoughness: 0.45, clearcoat: 0.12, clearcoatRoughness: 0.6, emissive: "#40180c", emissiveIntensity: 0.18 },
  hair: { roughness: 0.42, sheen: 0.7, sheenColor: "#ff8a5a", sheenRoughness: 0.4, clearcoat: 0.2 },
  shirt: { side: THREE.DoubleSide, specularIntensity: 0.25, emissive: "#ffe9c9", emissiveIntensity: 0.16, roughness: 0.92, envMapIntensity: 0.45, sheen: 0.1, sheenColor: "#fff4e0", sheenRoughness: 0.6 },
  trousers: { specularIntensity: 0.3, roughness: 0.9, envMapIntensity: 0.4, sheen: 0.15, sheenColor: "#5d74a8", sheenRoughness: 0.6 },
  shoes: { roughness: 0.4, clearcoat: 0.3 },
  glasses: { color: "#030304", roughness: 0.3, envMapIntensity: 0.35, clearcoat: 0.5, clearcoatRoughness: 0.12 },
  lens: { color: "#000000", roughness: 0, transparent: true, opacity: 0.07, depthWrite: false },
  eye: { roughness: 0.25, clearcoat: 0.7, clearcoatRoughness: 0.03, envMapIntensity: 0.55, vertexColors: true },
};

function Jason({ position = [0, 0, 0], rotationY = 0, scale = 1 }) {
  const gl = useThree((s) => s.gl);
  const { scene: src } = useGLTF("/models/jason.glb", false, true, (loader) => loader.setKTX2Loader(ktx2.detectSupport(gl)));
  const scene = useMemo(() => clone(src), [src]);
  const group = useRef();
  const rig = useRef(null);
  const orb = useRef(), orbLight = useRef();

  // ---- one-time rig setup: rest poses in scene space, morph meshes, materials ----------------------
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

    const mats = {}, morphs = [];
    scene.traverse((o) => {
      if (!o.isMesh) return;
      o.frustumCulled = false;
      const nm = o.material.name;
      if (!mats[nm]) {
        const { map, normalMap } = o.material;
        if (map) map.anisotropy = 8;
        mats[nm] = new THREE.MeshPhysicalMaterial({ name: nm, map, normalMap, ...LOOK[nm] });
        if (nm === "shirt") mats[nm].emissiveMap = map;
      }
      o.material = mats[nm];
      if (o.morphTargetDictionary) morphs.push(o);
    });

    rig.current = { bones, restQ, restP, restDir, cur, morphs, blinkAt: 2.5, blinkStart: -1, approveAt: 5 };
  }, [scene]);

  const tmp = useMemo(() => ({ q: new Q(), q2: new Q(), v: new V(), v2: new V(), v3: new V(), v4: new V(), p: new V(), look: new V(), d: new V() }), []);

  useFrame((state) => {
    const R = rig.current;
    if (!R || sceneState.t > 1.4) return;
    const { bones, restQ, restP, restDir, cur, morphs } = R;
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
    // the eyes cover the part of the turn the head leaves out
    const morph = { blink: lid, lookX: Math.max(-1, Math.min(1, yaw * 1.4)), lookY: Math.max(-1, Math.min(1, pitch * 1.8)) };
    morphs.forEach((o) => Object.entries(o.morphTargetDictionary).forEach(([k, i]) => (o.morphTargetInfluences[i] = morph[k])));

    // ---- arms: two-bone IK toward gesture targets (scene space: x = his left, y up, z = facing)
    const sweep = clamp01(sceneState.t * 3);
    // fingers = where the hand points, palm = where the palm faces; the forearm takes half of the twist
    const arm = (s, target, pole, fingers, palm) => {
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
      const restPalm = new V(s === "L" ? -1 : 1, 0, 0);
      const f = new Q().setFromUnitVectors(restDir[F], p);
      const a0 = restPalm.clone().applyQuaternion(f).projectOnPlane(p).normalize(), a1 = palm.clone().projectOnPlane(p).normalize();
      const twist = Math.atan2(a0.clone().cross(a1).dot(p), a0.dot(a1));
      drive(F, f.premultiply(new Q().setFromAxisAngle(p, twist * 0.5)).multiply(restQ[F]));
      drive(H, basis(fingers, palm).multiply(basis(restDir[H], restPalm).invert()).multiply(restQ[H]));
      return v4.clone();
    };
    // his left hand conducts: open palm, slow figure of eight, reaches for the hovered panel, presents on scroll
    const S = restP.upperArmL;
    const beat = Math.sin(t * 1.1), lift = Math.sin(t * 1.7 + 1);
    const targetL = new V(S.x + 0.20 + beat * 0.05, S.y - 0.17 + lift * 0.04, S.z + 0.25 + Math.cos(t * 1.1) * 0.04);
    targetL.lerp(new V(S.x + 0.36, S.y + 0.14, S.z + 0.16), sweep * 0.8);
    if (focus) { const dirF = look.clone().sub(S).normalize(); targetL.copy(S).addScaledVector(dirF, 0.42); }
    const wristL = arm("L", targetL, new V(0.5, -0.9, -0.2), new V(0.7 + beat * 0.18, 0.6 + lift * 0.14, 0.35), new V(-0.15, -0.45, 0.9));
    // right hand: open palm, turned up, carrying the decision light
    const SR = restP.upperArmR;
    const targetR = new V(SR.x - 0.13 + Math.sin(t * 1.3) * 0.02, SR.y - 0.17 + Math.sin(t * 1.9) * 0.02 + flash * 0.07, SR.z + 0.27);
    const fingersR = new V(-0.8, 0.22, 0.5), palmR = new V(0.12, 0.92, 0.38);
    const wrist = arm("R", targetR, new V(-0.5, -0.9, -0.1), fingersR, palmR);

    // ---- decision light: amber, always on over the open palm, flares at the moment of approval ------
    if (orb.current) {
      orb.current.position.copy(wrist).addScaledVector(fingersR.normalize(), 0.1).addScaledVector(palmR.normalize(), 0.115 + Math.sin(t * 2.1) * 0.006 + flash * 0.03);
      orb.current.scale.setScalar(1 + Math.sin(t * 2.1) * 0.05 + flash * 0.5);
      orbLight.current.intensity = 5 + flash * 7;
      scene.localToWorld(sceneState.handR.copy(orb.current.position));
      scene.localToWorld(sceneState.handL.copy(wristL).add(v.set(0.1, 0.13, 0.05)));
    }
  });

  return (
    <group ref={group} position={position} rotation={[0, rotationY, 0]} scale={scale}
      onClick={(e) => { e.stopPropagation(); if (sceneState.approve < 0) sceneState.approve = 0; }}>
      <primitive object={scene} />
      <group ref={orb}>
        <mesh>
          <sphereGeometry args={[0.022, 24, 24]} />
          <meshBasicMaterial color={DECISION} toneMapped={false} />
        </mesh>
        <Halo color="#ff9a1f" size={0.4} opacity={1} />
        <pointLight ref={orbLight} color={AMBER} distance={2.6} decay={2} intensity={5} />
      </group>
    </group>
  );
}

export default Jason;
