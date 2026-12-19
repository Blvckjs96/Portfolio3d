import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { KTX2Loader } from "three/examples/jsm/loaders/KTX2Loader.js";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { AMBER, clamp01, glow, sceneState, smooth } from "./shared";
import { getStage } from "../lib/stage";
import Halo from "./Halo";

const ktx2 = new KTX2Loader().setTranscoderPath("/basis/");

const DECISION = glow("#ff9a24", 5);
const V = THREE.Vector3, Q = THREE.Quaternion;
const NAMES = ["hips", "spine", "chest", "neck", "head", "eyeL", "eyeR", "clavL", "clavR", "upperArmL", "upperArmR", "humerusL", "humerusR", "forearmL", "forearmR", "twistAL", "twistAR", "twistBL", "twistBR", "handL", "handR", "fingersL", "fingersR", "indexL", "indexR", "thumbL", "thumbR"];
const PARENT = { spine: "hips", chest: "spine", neck: "chest", head: "neck", eyeL: "head", eyeR: "head", clavL: "chest", clavR: "chest", upperArmL: "clavL", upperArmR: "clavR", humerusL: "upperArmL", humerusR: "upperArmR", forearmL: "humerusL", forearmR: "humerusR", twistAL: "forearmL", twistAR: "forearmR", twistBL: "forearmL", twistBR: "forearmR", handL: "forearmL", handR: "forearmR", fingersL: "handL", fingersR: "handR", indexL: "handL", indexR: "handR", thumbL: "handL", thumbR: "handR" };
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

// One gesture per chapter and arm, in scene space (x = his left, y up, z = facing), offsets from the shoulder in metres.
// to: wrist, pole: where the elbow hangs, fingers / palm: where the open hand points and faces.
const ARM = (to, pole, fingers, palm) => ({ to: new V(...to), pole: new V(...pole), fingers: new V(...fingers).normalize(), palm: new V(...palm).normalize() });
const LEFT = [
  ARM([0.20, -0.17, 0.25], [0.5, -0.9, -0.2], [0.7, 0.6, 0.35], [-0.15, -0.45, 0.9]),   // conducts
  ARM([0.33, -0.05, 0.20], [0.4, -0.9, -0.3], [0.9, 0.2, 0.35], [-0.15, 0.75, 0.6]),     // presents the screens
  ARM([0.30, -0.10, 0.22], [0.4, -0.9, -0.3], [0.85, 0.25, 0.4], [-0.1, 0.8, 0.55]),     // holds out the shield
  ARM([0.36, -0.03, 0.16], [0.4, -0.9, -0.3], [0.95, 0.1, 0.25], [0.0, -0.35, 0.9]),     // along the timeline
  ARM([0.34, -0.01, 0.20], [0.4, -0.9, -0.3], [0.75, 0.55, 0.3], [0.65, -0.25, 0.7]),    // open palm toward the checkpoint
];
const RIGHT = [
  ARM([-0.13, -0.17, 0.27], [-0.5, -0.9, -0.1], [-0.8, 0.22, 0.5], [0.12, 0.92, 0.38]),  // carries the decision light
  ARM([-0.22, -0.23, 0.22], [-0.5, -0.9, -0.2], [-0.75, 0.05, 0.6], [0.15, 0.9, 0.4]),
  ARM([-0.31, -0.19, 0.17], [-0.4, -0.9, -0.3], [-0.9, -0.05, 0.4], [0.1, 0.8, 0.55]),
  ARM([-0.20, -0.22, 0.22], [-0.5, -0.9, -0.2], [-0.75, 0.05, 0.6], [0.15, 0.9, 0.4]),
  ARM([-0.17, -0.10, 0.28], [-0.6, -0.9, -0.1], [-0.7, 0.3, 0.6], [0.12, 0.92, 0.38]),
];
const RAISED = ARM([-0.24, 0.23, 0.13], [-0.9, -0.5, -0.2], [-0.35, 0.75, 0.5], [0.15, 0.55, 0.8]); // holds the light up while a year is open
const TURN = [-0.3, 0.1, 0.12, 0.42, 0.4], TURN_M = [-0.2, 0, 0.1, 0.05, 0.2]; // how far he turns away from the lens
const mixArm = (out, list, i, f) => {
  const a = list[i], b = list[Math.min(list.length - 1, i + 1)];
  for (const k of ["to", "pole", "fingers", "palm"]) out[k].copy(a[k]).lerp(b[k], f);
  return out;
};
const signed = (a, b, axis) => Math.atan2(a.clone().cross(b).dot(axis), a.dot(b));

function Jason({ position, scale, isMobile }) {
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

  const tmp = useMemo(() => ({ L: ARM([0, 0, 0], [0, 0, 1], [0, 0, 1], [0, 0, 1]), R: ARM([0, 0, 0], [0, 0, 1], [0, 0, 1], [0, 0, 1]), point: 0, reach: new V(0.8, 0.1, 0.5), q: new Q(), q2: new Q(), v: new V(), v2: new V(), v3: new V(), v4: new V(), p: new V(), look: new V(), d: new V() }), []);

  useFrame((state, dt) => {
    const R = rig.current;
    if (!R) return;
    const { bones, restQ, restP, restDir, cur, morphs } = R;
    const t = state.clock.elapsedTime;
    const { q, q2, v, v2, v3, v4, p, look, d } = tmp;
    const ci = Math.min(3, Math.floor(sceneState.t)), cf = smooth(clamp01(sceneState.t - ci)), T = isMobile ? TURN_M : TURN;
    group.current.rotation.y = sceneState.az + T[ci] + (T[ci + 1] - T[ci]) * cf;
    scene.updateMatrixWorld(true);

    const drive = (name, desired) => {
      const par = PARENT[name];
      q.copy(par ? cur[par] : restQ[name]).invert().multiply(desired); // local = parentRoot^-1 * desired
      bones[name].quaternion.copy(q);
      cur[name].copy(desired);
    };
    NAMES.forEach((n) => cur[n].copy(restQ[n]));

    // ---- approval cycle: propose -> nod -> amber decision. Nothing to press. -----------------
    if (sceneState.approve >= 0) sceneState.approve = sceneState.approve + dt / 1.8 > 1 ? -1 : sceneState.approve + dt / 1.8;
    const { sent = 0 } = getStage();
    if (sent !== R.sent) { if (R.sent !== undefined || sent) sceneState.approve = 0; R.sent = sent; }
    const a = sceneState.approve;
    if (t > R.approveAt && a < 0 && (sceneState.t < 0.6 || sceneState.t > 3.5) && !document.hidden) { sceneState.approve = 0; R.approveAt = t + 9; }
    const nod = a > 0.12 && a < 0.5 ? Math.sin(((a - 0.12) / 0.38) * Math.PI) : 0;
    const flash = a >= 0 ? Math.sin(Math.min(1, a) * Math.PI) : 0;
    sceneState.flash = flash;

    // ---- where he looks: pointer, or the panel being hovered ---------------------------------
    const { project, year } = getStage(), chosen = (project >= 0 && Math.abs(sceneState.t - 1) < 0.5) || (year >= 0 && Math.abs(sceneState.t - 3) < 0.5);
    const aim = chosen ? sceneState.point : null, focus = aim || sceneState.focus;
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

    // ---- blink --------------------------------------------------------------------------------
    if (R.blinkStart < 0 && t > R.blinkAt) { R.blinkStart = t; R.blinkAt = t + 2.4 + Math.random() * 3.2; }
    let lid = 0;
    if (R.blinkStart >= 0) {
      const k = (t - R.blinkStart) / 0.16;
      if (k >= 1) R.blinkStart = -1; else lid = Math.sin(k * Math.PI);
    }
    // the eyes cover the part of the turn the head leaves out
    const morph = { blink: lid, lookX: Math.max(-1, Math.min(1, yaw * 1.4)), lookY: Math.max(-1, Math.min(1, pitch * 1.8)) };

    // ---- arms. The collarbone helps above 35 degrees, the upper arm swings, the humerus turns inside the
    // sleeve so the elbow only ever hinges, and the rest of the turn is spread down the forearm to the wrist.
    const arm = (s, { to, pole, fingers, palm }) => {
      const U = "upperArm" + s, F = "forearm" + s, H = "hand" + s, C = "clav" + s, sg = s === "L" ? 1 : -1;
      const L1 = restP[F].distanceTo(restP[U]), L2 = restP[H].distanceTo(restP[F]);
      const solve = (shoulder) => {                                        // elbow and wrist for a shoulder position
        d.copy(restP[U]).add(to).sub(shoulder);
        const dist = Math.max(0.12, Math.min((L1 + L2) * 0.985, d.length()));
        d.normalize();
        const along = (L1 * L1 - L2 * L2 + dist * dist) / (2 * dist);
        v2.copy(pole).addScaledVector(d, -pole.dot(d)).normalize();
        v3.copy(shoulder).addScaledVector(d, along).addScaledVector(v2, Math.sqrt(Math.max(0, L1 * L1 - along * along)));
        v4.copy(shoulder).addScaledVector(d, dist);
      };
      solve(restP[U]);
      p.copy(v3).sub(restP[U]).normalize();
      const lift = Math.max(0, restDir[U].angleTo(p) - 0.61) * 0.38;
      const clav = new Q().setFromAxisAngle(restDir[U].clone().cross(p).normalize(), lift).premultiply(rot("z", sg * br * 0.02));
      drive(C, clav.clone().multiply(restQ[C]));
      v.copy(restP[U]).sub(restP[C]).applyQuaternion(clav).add(restP[C]); // where the collarbone leaves the shoulder
      solve(v);
      const u = v3.clone().sub(v).normalize(), f = v4.clone().sub(v3).normalize(), bend = u.angleTo(f);
      const swing = new Q().setFromUnitVectors(restDir[U], u);
      drive(U, swing.clone().multiply(restQ[U]));
      const hinge = restDir[U].clone().cross(restDir[F]).normalize().applyQuaternion(swing), want = u.clone().cross(f);
      const turn = want.lengthSq() > 0.003 ? signed(hinge, want.normalize(), u) * clamp01((bend - 0.14) / 0.52) : 0;
      const hum = new Q().setFromAxisAngle(u, turn).multiply(swing);
      drive("humerus" + s, hum.clone().multiply(restQ["humerus" + s]));
      const fore = new Q().setFromUnitVectors(restDir[F].clone().applyQuaternion(hum), f).multiply(hum);
      drive(F, fore.clone().multiply(restQ[F]));
      const restPalm = new V(-sg, 0, 0);
      const twist = signed(restPalm.clone().applyQuaternion(fore).projectOnPlane(f).normalize(), palm.clone().projectOnPlane(f).normalize(), f);
      [["twistA", 0.45], ["twistB", 0.88]].forEach(([n, k]) => drive(n + s, new Q().setFromAxisAngle(f, twist * k).multiply(fore).multiply(restQ[n + s])));
      const hand = basis(fingers, palm).multiply(basis(restDir[H], restPalm).invert());
      drive(H, hand.clone().multiply(restQ[H]));
      morph["raise" + s] = smooth(clamp01((restDir[U].angleTo(u) - 0.436) / 1.309));
      morph["bend" + s] = smooth(clamp01(bend / 1.745));
      return { wrist: v4.clone(), hand };
    };
    mixArm(tmp.L, LEFT, ci, cf); mixArm(tmp.R, RIGHT, ci, cf);
    if (getStage().year >= 0 || tmp.lift > 0.001) {
      tmp.lift = THREE.MathUtils.damp(tmp.lift ?? 0, getStage().year >= 0 ? 1 : 0, 4, dt);
      for (const k of ["to", "pole", "fingers", "palm"]) tmp.R[k].lerp(RAISED[k], smooth(tmp.lift));
    }
    const hero = 1 - clamp01(sceneState.t), beat = Math.sin(t * 1.1), up = Math.sin(t * 1.7 + 1), calm = 0.35 + 0.65 * hero;
    tmp.L.to.x += beat * 0.05 * calm; tmp.L.to.y += up * 0.04 * calm; tmp.L.to.z += Math.cos(t * 1.1) * 0.04 * calm;
    tmp.L.fingers.x += beat * 0.18 * calm; tmp.L.fingers.y += up * 0.14 * calm;
    tmp.R.to.x += Math.sin(t * 1.3) * 0.02; tmp.R.to.y += Math.sin(t * 1.9) * 0.02 + flash * 0.07;
    // a chosen screen or year: he reaches out and points at it, then lets go again
    const S = restP.upperArmL;
    const mine = focus && look.x > -0.1; // what lies across his body is left to the raised right hand
    tmp.point = THREE.MathUtils.damp(tmp.point, mine ? 1 : 0, 5, dt);
    if (mine) tmp.reach.lerp(v.copy(look).sub(S).normalize(), 1 - Math.exp(-8 * dt)).normalize();
    if (tmp.point > 0.002) {
      const r = tmp.reach, k = smooth(tmp.point);
      tmp.L.to.lerp(v.copy(r).multiplyScalar(0.46), k);
      tmp.L.fingers.normalize().lerp(v.copy(r).add(v2.set(0.05, 0.1, 0)), k);
      tmp.L.palm.lerp(v.set(0.25, -0.75, 0.6), k * (chosen ? 1 : 0.2));
    }
    const L = arm("L", tmp.L), Rr = arm("R", tmp.R), wrist = Rr.wrist, fingersR = tmp.R.fingers, palmR = tmp.R.palm;
    const pk = chosen ? smooth(tmp.point) : 0;                               // index leads, the others relax a little
    tmp.curl = THREE.MathUtils.damp(tmp.curl ?? 0, pk, 6, dt);
    [["L", tmp.curl], ["R", 0.12]].forEach(([s, k]) => {
      const { hand } = s === "L" ? L : Rr, sg = s === "L" ? 1 : -1;
      const ax = new V(0, 0, sg).applyQuaternion(hand), fold = (n, a) => drive(n + s, new Q().setFromAxisAngle(ax, a).multiply(hand).multiply(restQ[n + s]));
      fold("fingers", -k * 0.38); fold("index", k * 0.05); fold("thumb", -k * 0.2);
    });
    morphs.forEach((o) => Object.entries(o.morphTargetDictionary).forEach(([k, i]) => (o.morphTargetInfluences[i] = morph[k] ?? 0)));

    // ---- decision light: amber, always on over the open palm, flares at the moment of approval ------
    // amber belongs to decisions only: hero, checkpoint, and the moment something is chosen
    const duty = Math.max(1 - clamp01(sceneState.t * 2 - 0.6), clamp01((sceneState.t - 3.4) * 2.5), pk);
    orb.current.position.copy(wrist).addScaledVector(fingersR.normalize(), 0.1).addScaledVector(palmR.normalize(), 0.115 + Math.sin(t * 2.1) * 0.006 + flash * 0.03);
    orb.current.scale.setScalar((1 + Math.sin(t * 2.1) * 0.05 + flash * 0.5) * Math.max(0.001, duty));
    orbLight.current.intensity = (5 + flash * 7) * duty;
    scene.localToWorld(sceneState.handR.copy(orb.current.position));
    v.copy(tmp.L.fingers).normalize().multiplyScalar(0.16).add(L.wrist);
    scene.localToWorld(sceneState.handL.copy(v));
  });

  return (
    <group ref={group} position={position} scale={scale}
      onClick={() => { if (sceneState.approve < 0) sceneState.approve = 0; }}>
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
