import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { KTX2Loader } from "three/examples/jsm/loaders/KTX2Loader.js";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { AZ, AMBER, UNIT, clamp01, glow, sceneState, smooth } from "./shared";
import { ACTS, APPROVE, AT, MORPHS, POINTING, RATE, SIZE, SUBJECTS, clipTime, loadMotion, sample } from "./acting";
import { getStage } from "../lib/stage";
import Halo from "./Halo";

const ktx2 = new KTX2Loader().setTranscoderPath("/basis/");

const DECISION = glow("#ff9a24", 5);
const V = THREE.Vector3, Q = THREE.Quaternion, damp = THREE.MathUtils.damp, RAD = Math.PI / 180;
const PARENT = { hips: null, spine: "hips", chest: "spine", neck: "chest", head: "neck" };
for (const s of "LR") Object.assign(PARENT, { ["clav" + s]: "chest", ["upperArm" + s]: "clav" + s, ["humerus" + s]: "upperArm" + s, ["forearm" + s]: "humerus" + s, ["twistA" + s]: "forearm" + s, ["twistB" + s]: "forearm" + s, ["hand" + s]: "forearm" + s, ["mid1" + s]: "hand" + s, ["thigh" + s]: "hips", ["shin" + s]: "thigh" + s, ["foot" + s]: "shin" + s });
const NAMES = Object.keys(PARENT);
const AIM = {}; // the joint each bone points at
for (const s of "LR") Object.assign(AIM, { ["upperArm" + s]: "forearm" + s, ["forearm" + s]: "hand" + s, ["hand" + s]: "mid1" + s, ["thigh" + s]: "shin" + s, ["shin" + s]: "foot" + s });
const FINGERS = ["idx", "mid", "rng", "pky", "thb"];
const AX = { x: new V(1, 0, 0), y: new V(0, 1, 0), z: new V(0, 0, 1) };
const basis = (dir, normal) => {
  const y = dir.clone().normalize(), z = normal.clone().projectOnPlane(y).normalize();
  return new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z));
};
const rot = (a, ang) => new Q().setFromAxisAngle(AX[a], ang);

// clay response per region; colour, folds and occlusion come from the baked textures in the GLB
const LOOK = {
  skin: { roughness: 0.52, sheen: 1, sheenColor: "#ff9a78", sheenRoughness: 0.45, clearcoat: 0.12, clearcoatRoughness: 0.6, emissive: "#40180c", emissiveIntensity: 0.18 },
  hand: { roughness: 0.52, sheen: 1, sheenColor: "#ff9a78", sheenRoughness: 0.45, clearcoat: 0.12, clearcoatRoughness: 0.6, emissive: "#40180c", emissiveIntensity: 0.18 },
  hair: { roughness: 0.42, sheen: 0.7, sheenColor: "#ff8a5a", sheenRoughness: 0.4, clearcoat: 0.2 },
  shirt: { side: THREE.DoubleSide, specularIntensity: 0.25, emissive: "#ffe9c9", emissiveIntensity: 0.16, roughness: 0.92, envMapIntensity: 0.45, sheen: 0.1, sheenColor: "#fff4e0", sheenRoughness: 0.6 },
  trousers: { specularIntensity: 0.3, roughness: 0.9, envMapIntensity: 0.4, sheen: 0.15, sheenColor: "#5d74a8", sheenRoughness: 0.6 },
  shoes: { roughness: 0.4, clearcoat: 0.3 },
  glasses: { color: "#030304", roughness: 0.3, envMapIntensity: 0.35, clearcoat: 0.5, clearcoatRoughness: 0.12 },
  lens: { color: "#000000", roughness: 0, transparent: true, opacity: 0.07, depthWrite: false },
  eye: { roughness: 0.25, clearcoat: 0.7, clearcoatRoughness: 0.03, envMapIntensity: 0.55, vertexColors: true },
};

const TURN = [-0.3, 0.1, 0.12, 0.42, 0.3], TURN_M = [-0.2, 0, 0.1, 0.05, 0.2]; // how far he turns away from the lens
// where he stands, in stage units across the frame and toward the lens. Experience: he walks along the years as the page scrolls.
const stand = (i, hold, small) => (small ? [0, 0] : [[0, 0], [0, 0], [-0.1, 0], [0.3 + hold * 1.4, 0.5], [0, 0]][i]);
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
    const bones = {}, restQ = {}, restP = {}, cur = {}, pos = {};
    NAMES.forEach((n) => {
      const b = scene.getObjectByName(n);
      const m = new THREE.Matrix4().multiplyMatrices(inv, b.matrixWorld);
      const p = new V(), q = new Q(), s = new V();
      m.decompose(p, q, s);
      bones[n] = b; restP[n] = p; restQ[n] = q; cur[n] = q.clone(); pos[n] = p.clone();
    });
    for (const s of "LR") bones["tip" + s] = scene.getObjectByName("idx3" + s);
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

    const fingers = [];
    for (const s of "LR") FINGERS.forEach((f, n) => { for (let j = 0; j < 3; j++) { const b = scene.getObjectByName(`${f}${j + 1}${s}`); fingers.push({ b, rest: (b.userData.rest ??= b.quaternion.clone()), at: AT["hand" + s] + n * 4, j, thumb: f === "thb", m: s === "L" ? 1 : -1 }); } });
    const v = ACTS[0][0].v.slice();
    rig.current = { bones, restQ, restP, restDir, cur, pos, morphs, fingers, v, want: v.slice(), a: v.slice(), b: v.slice(), off: new Float32Array(SIZE), eased: 1, since: ACTS.map(() => 0), motion: null, beat: ACTS.map(() => 0), chapter: 0, until: 0, blinkAt: 2.5, blinkStart: -1, blinkFor: 0.16, approveAt: 9, breath: 0, gaze: { yaw: 0, pitch: 0, hy: 0, hp: 0, until: 0, i: 0, mx: 0, my: 0, moved: -9, jx: 0, jy: 0 }, feet: null, side: "L", point: 0, yes: 0 };
    const R = rig.current;
    loadMotion().then((m) => (R.motion = m), () => {}); // without the clips he still acts, only with fewer beats
  }, [scene]);

  const tmp = useMemo(() => ({ q0: new Q(), q: new Q(), v: new V(), v2: new V(), v3: new V(), v4: new V(), p: new V(), look: new V(), d: new V(), reach: new V(0.8, 0.1, 0.5), arm: { L: [0, 1, 2, 3].map(() => new V()), R: [0, 1, 2, 3].map(() => new V()) } }), []);

  useFrame((state, step) => {
    const R = rig.current;
    if (!R) return;
    const { bones, restQ, restP, restDir, cur, pos, morphs, v: pose, want, gaze: G } = R;
    const dt = Math.min(step, 0.1), t = state.clock.elapsedTime, { project, year, sent = 0 } = getStage();
    const { q, v, v2, v3, v4, p, look, d } = tmp, near = (i) => Math.abs(sceneState.t - i) < 0.5;
    const ci = Math.min(3, Math.floor(sceneState.t)), cf = smooth(clamp01(sceneState.t - ci)), T = isMobile ? TURN_M : TURN, k = scale / UNIT;

    // ---- where he stands and faces. Between chapters he steps toward the visitor and back -----------------
    const a0 = stand(ci, sceneState.hold, isMobile), a1 = stand(ci + 1, ci === 2 ? 0 : sceneState.hold, isMobile), go = isMobile ? 0 : Math.sin(cf * Math.PI) * 0.9;
    const sx = a0[0] + (a1[0] - a0[0]) * cf, sz = a0[1] + (a1[1] - a0[1]) * cf + go, face = sceneState.az + T[ci] + (T[ci + 1] - T[ci]) * cf;
    v.set(sx, 0, sz).applyAxisAngle(AX.y, sceneState.az);
    group.current.position.set(position[0] + v.x * k, position[1], position[2] + v.z * k); group.current.rotation.y = face;
    group.current.updateWorldMatrix(true, false); scene.updateWorldMatrix(false, false);

    const drive = (name, desired) => {
      const par = PARENT[name];
      bones[name].quaternion.copy(q.copy(par ? cur[par] : restQ[name]).invert().multiply(desired)); // local = parentRoot^-1 * desired
      cur[name].copy(desired);
    };
    const turned = (name) => cur[name].clone().multiply(restQ[name].clone().invert());                // how far a bone has left its rest
    const place = (name) => { const par = PARENT[name]; return pos[name].copy(restP[name]).sub(restP[par]).applyQuaternion(turned(par)).add(pos[par]); };
    pos.hips.copy(restP.hips);

    // ---- approval: the server has the message, he raises his open hand, the signal runs on ----------------
    const contact = sceneState.t > 3.5;
    if (sceneState.approve >= 0) { sceneState.approve += dt / (contact ? 3.6 : 1.8); if (sceneState.approve > 1) sceneState.approve = -1; }
    if (sent !== R.sent) { if (R.sent !== undefined || sent) sceneState.approve = 0; R.sent = sent; }
    const a = sceneState.approve;
    if (t > R.approveAt && a < 0 && sceneState.t < 0.6 && R.beat[0] && !document.hidden) { sceneState.approve = 0; R.approveAt = t + 11; }
    const nod = a > 0.12 && a < 0.5 ? Math.sin(((a - 0.12) / 0.38) * Math.PI * (contact ? 2 : 1)) * (contact ? 0.7 : 1) : 0;
    sceneState.flash = a >= 0 ? Math.sin(Math.min(1, a) * Math.PI) : 0;
    R.yes = damp(R.yes, contact && a >= 0 && a < 0.86 ? 1 : 0, 6, dt);

    // ---- which beat of the chapter he is in; a new chapter starts at its first one ---------------------------
    const here = Math.round(sceneState.t), M = R.motion, TIRED = ACTS[3].length - 1;
    const play = (i, n) => {
      R.beat[i] = n; R.since[i] = t; R.eased = 0;
      const { clip, time: [lo, hi] } = ACTS[i][n];
      R.until = t + (clip ? (M ? clipTime(M, clip) - 0.5 : 0) : lo + Math.random() * (hi - lo));
    };
    if (here !== R.chapter) { R.chapter = here; R.restAt = Math.max(R.restAt ?? 0, t + 3); play(here, here ? 0 : 1); }
    else if (!R.on && M) { R.on = true; play(here, 0); }
    else if (t > R.until) { const n = ACTS[here].length - (here === 3 ? 1 : 0), next = (R.beat[here] + 1) % n; play(here, !here && !next && Math.random() < 0.6 ? 1 : next); } // he greets once, now and then again
    // half way down the years the work wears him out for a moment, then he straightens up
    if (here === 3 && M && year < 0 && sceneState.hold > 0.42 && sceneState.hold < 0.75 && t > R.restAt) { R.restAt = t + 25; play(3, TIRED); }
    const read = (i, out) => {
      const P = ACTS[i][R.beat[i]], at = t - R.since[i];
      out.set(P.v);
      if (M) { if (P.clip) sample(M, P.clip, at, out); else sample(M, P.body ?? "relax", t * 0.9, out, { arms: false, body: 0.85, loop: true }); }
      P.live?.(out, t, M && P.clip ? at / clipTime(M, P.clip) : 0);
      return out;
    };
    const A = read(ci, R.a), B = read(ci + 1, R.b);
    for (let i = 0; i < SIZE; i++) want[i] = A[i] + (B[i] - A[i]) * cf;
    if (R.yes > 0.001) for (let i = 0; i < AT.body; i++) want[i] += (APPROVE[i] - want[i]) * smooth(clamp01(R.yes));
    // a beat starts from wherever the last one left him and carries the difference off, so nothing ever snaps
    if (!R.eased) for (let i = 0; i < SIZE; i++) R.off[i] = pose[i] - want[i];
    R.eased = Math.min(1, R.eased + dt / 0.95); const left = 1 - smooth(R.eased);
    for (let i = 0; i < SIZE; i++) pose[i] = damp(pose[i], want[i] + R.off[i] * left, RATE[i], dt);

    // ---- attention: what was chosen, what the pointer does, otherwise whatever matters in this chapter --------
    const chosen = (project >= 0 && near(1)) || (year >= 0 && near(3)), aim = chosen ? sceneState.point : null;
    if (Math.hypot(state.pointer.x - G.mx, state.pointer.y - G.my) > 0.03) { G.mx = state.pointer.x; G.my = state.pointer.y; G.moved = t; }
    if (t > G.until) { G.until = t + 1.3 + Math.random() * 2.6; G.i = Math.floor(Math.random() * 12); G.jx = (Math.random() - 0.5) * 0.07; G.jy = (Math.random() - 0.5) * 0.05; }
    const S = SUBJECTS[here];
    if (aim) look.copy(aim); else if (R.yes > 0.3 || (!here && !R.beat[0]) || ACTS[here][R.beat[here]].clip === "talk") look.copy(state.camera.position);
    else if (sceneState.focus) look.copy(sceneState.focus);
    else if (t - G.moved < 1.6) look.set(G.mx, G.my, 0.5).unproject(state.camera).sub(state.camera.position).normalize().multiplyScalar(9).add(state.camera.position);
    else if (G.i % 4 === 3) look.copy(state.camera.position);
    else look.fromArray(S[G.i % S.length]).applyAxisAngle(AX.y, AZ[here]).multiplyScalar(k).add(v.fromArray(position));
    scene.worldToLocal(look);
    d.copy(look).sub(restP.head);
    const yaw = THREE.MathUtils.clamp(Math.atan2(d.x, d.z), -0.95, 0.95) + G.jx, pitch = THREE.MathUtils.clamp(Math.atan2(d.y, Math.hypot(d.x, d.z)), -0.4, 0.4) + G.jy;
    if (Math.abs(yaw - G.yaw) > 0.5 && R.blinkStart < 0 && t > (G.blinked ?? 0) + 1) { R.blinkAt = t; G.blinked = t; }      // a large glance starts with a blink
    G.yaw = damp(G.yaw, yaw, 13, dt); G.pitch = damp(G.pitch, pitch, 13, dt);                                          // the eyes go first,
    G.hy = damp(G.hy, yaw, 3.4, dt); G.hp = damp(G.hp, pitch, 3.4, dt);                                                // the head follows

    // ---- spine: breath, the lean of the pose, weight moving from leg to leg --------------------------------------
    const breath = pose[AT.breath], [lx, ly, lz] = [pose[AT.lean], pose[AT.lean + 1], pose[AT.lean + 2]];
    R.breath += dt * (1.15 + breath * 0.4);
    const inh = Math.sin(R.breath - 0.5 * Math.sin(R.breath)), shift = Math.sin(t * 0.31) * 0.6 + Math.sin(t * 0.53 + 2) * 0.4;
    const bend = (i, k = 1, ky = k) => { v.fromArray(pose, AT.body + i * 3); v.x *= k; v.y *= ky; v.z *= k; const w = v.length(); return w > 1e-5 ? new Q().setFromAxisAngle(v.divideScalar(w), w) : new Q(); };
    const hips = bend(0), low = hips.clone().multiply(bend(1)), high = low.clone().multiply(bend(2)), nape = high.clone().multiply(bend(3, 0.6, 0.3)), top = nape.clone().multiply(bend(4, 0.6, 0.3));
    drive("hips", hips.clone().multiply(restQ.hips)); place("spine");
    drive("spine", rot("z", lz + shift * 0.012).multiply(rot("y", ly * 0.5 + G.hy * 0.08)).multiply(rot("x", lx * 0.6 - inh * 0.006 * breath)).multiply(low).multiply(restQ.spine)); place("chest");
    drive("chest", rot("z", lz * 1.2 - shift * 0.008).multiply(rot("y", ly + G.hy * 0.2)).multiply(rot("x", lx - inh * 0.022 * breath)).multiply(high).multiply(restQ.chest)); place("neck");
    // the head looks where he looks: of the body under it only a part comes through
    const still = (b, k) => b.slerp(tmp.q0, k), hx = -G.hp * 0.72 - pose[AT.head] + nod * 0.22, hz = pose[AT.head + 1] + Math.sin(t * 0.47) * 0.015;
    drive("neck", rot("y", G.hy * 0.45).multiply(rot("z", hz * 0.4)).multiply(rot("x", lx * 0.6 + hx * 0.4)).multiply(still(nape, 0.35)).multiply(restQ.neck)); place("head");
    drive("head", rot("y", G.hy * 0.8).multiply(rot("z", hz)).multiply(rot("x", hx + inh * 0.006)).multiply(still(top, 0.5)).multiply(restQ.head));

    // ---- face ---------------------------------------------------------------------------------------------------------
    if (R.blinkStart < 0 && t > R.blinkAt) { R.blinkStart = t; R.blinkFor = 0.15 + pose[AT.lid] * 0.3; R.blinkAt = t + (Math.random() < 0.16 ? 0.32 : 2 + Math.random() * 3.6); }
    let lid = 0;
    if (R.blinkStart >= 0) { const c = (t - R.blinkStart) / R.blinkFor; if (c >= 1) R.blinkStart = -1; else lid = Math.sin(Math.sqrt(c) * Math.PI); }
    const morph = { blink: Math.max(lid, pose[AT.lid] + Math.max(0, -G.pitch) * 0.35), lookX: THREE.MathUtils.clamp((G.yaw - G.hy * 0.8) * 2.4, -1, 1), lookY: THREE.MathUtils.clamp((G.pitch + hx) * 2.2, -1, 1) };
    MORPHS.forEach((n, i) => (morph[n] = clamp01(pose[AT.face + i] * (0.93 + 0.07 * Math.sin(t * 0.9 + i * 2)))));

    // ---- one finger: the hand on the side of what was chosen points at it -------------------------------------------------
    if (aim && Math.abs(look.x) > 0.12) R.side = look.x > 0 ? "L" : "R";
    R.point = damp(R.point, aim ? 1 : 0, aim ? 6 : 4, dt);
    const pk = smooth(clamp01(R.point)), arms = tmp.arm;
    if (aim) tmp.reach.lerp(v.copy(look).sub(restP["upperArm" + R.side]).normalize(), 1 - Math.exp(-9 * dt)).normalize();

    // ---- arms. The collarbone helps above 35 degrees, the upper arm swings, the humerus turns inside the
    // sleeve so the elbow only ever hinges, and the rest of the turn is spread down the forearm to the wrist.
    const body = turned("chest");
    const arm = (s) => {
      const U = "upperArm" + s, F = "forearm" + s, H = "hand" + s, C = "clav" + s, sg = s === "L" ? 1 : -1, [to, pole, fingers, palm] = arms[s];
      [to, pole, fingers, palm].forEach((o, i) => o.fromArray(pose, AT[s] + i * 3));
      if (s === R.side && pk > 0.002) { const r = tmp.reach; to.lerp(v.copy(r).multiplyScalar(0.44), pk); fingers.normalize().lerp(r, pk); palm.normalize().lerp(v.set(-sg * 0.25, -0.9, 0.35), pk); pole.normalize().lerp(v.set(sg * 0.5, -0.9, -0.2), pk); }
      fingers.normalize(); palm.normalize(); pole.normalize();
      const L1 = restP[F].distanceTo(restP[U]), L2 = restP[H].distanceTo(restP[F]), root = place(C);
      const u0 = restDir[U].clone().applyQuaternion(body), sh = restP[U].clone().sub(restP[C]).applyQuaternion(body).add(root), goal = sh.clone().add(to);
      const solve = (shoulder) => {                                        // elbow and wrist for a shoulder position
        d.copy(goal).sub(shoulder);
        const dist = Math.max(0.12, Math.min((L1 + L2) * 0.985, d.length()));
        d.normalize();
        const along = (L1 * L1 - L2 * L2 + dist * dist) / (2 * dist);
        v2.copy(pole).addScaledVector(d, -pole.dot(d)).normalize();
        v3.copy(shoulder).addScaledVector(d, along).addScaledVector(v2, Math.sqrt(Math.max(0, L1 * L1 - along * along)));
        v4.copy(shoulder).addScaledVector(d, dist);
      };
      solve(sh);
      p.copy(v3).sub(sh).normalize();
      const lift = Math.max(0, u0.angleTo(p) - 0.61) * 0.38;
      const clav = new Q().setFromAxisAngle(u0.clone().cross(p).normalize(), lift).premultiply(rot("z", sg * (inh * 0.024 * breath + pose[AT.up] * 0.10))).multiply(body);
      drive(C, clav.clone().multiply(restQ[C]));
      v.copy(restP[U]).sub(restP[C]).applyQuaternion(clav).add(root);      // where the collarbone leaves the shoulder
      solve(v);
      const u = v3.clone().sub(v).normalize(), f = v4.clone().sub(v3).normalize(), bend = u.angleTo(f);
      const swing = new Q().setFromUnitVectors(u0, u).multiply(body);
      drive(U, swing.clone().multiply(restQ[U]));
      const hinge = restDir[U].clone().cross(restDir[F]).normalize().applyQuaternion(swing), hingeTo = u.clone().cross(f);
      const turn = hingeTo.lengthSq() > 0.003 ? signed(hinge, hingeTo.normalize(), u) * clamp01((bend - 0.14) / 0.52) : 0;
      const hum = new Q().setFromAxisAngle(u, turn).multiply(swing);
      drive("humerus" + s, hum.clone().multiply(restQ["humerus" + s]));
      const fore = new Q().setFromUnitVectors(restDir[F].clone().applyQuaternion(hum), f).multiply(hum);
      drive(F, fore.clone().multiply(restQ[F]));
      // a wrist bends 60 degrees at most: beyond that the hand follows the forearm
      const off = f.angleTo(fingers); if (off > 1.05) fingers.lerp(f, 1 - 1.05 / off).normalize();
      const restPalm = new V(-sg, 0, 0);
      const twist = signed(restPalm.clone().applyQuaternion(fore).projectOnPlane(f).normalize(), palm.clone().projectOnPlane(f).normalize(), f);
      [["twistA", 0.45], ["twistB", 0.88]].forEach(([n, w]) => drive(n + s, new Q().setFromAxisAngle(f, twist * w).multiply(fore).multiply(restQ[n + s])));
      drive(H, basis(fingers, palm).multiply(basis(restDir[H], restPalm).invert()).multiply(restQ[H]));
      morph["raise" + s] = smooth(clamp01((restDir[U].angleTo(u) - 0.436) / 1.309));
      morph["bend" + s] = smooth(clamp01(bend / 1.745));
    };
    arm("L"); arm("R");
    const pointing = AT["hand" + R.side];
    R.fingers.forEach(({ b, rest, at, j, thumb, m }) => {
      const g = (i) => { const n = at + i, o = n - pointing; return pk > 0 && o >= 0 && o < 21 ? pose[n] + (POINTING[o] - pose[n]) * pk : pose[n]; };
      b.quaternion.copy(rest);
      if (!j) { if (thumb) b.quaternion.multiply(rot("y", g(4) * RAD * m)); b.quaternion.multiply(rot("z", g(3) * RAD * m)); }
      b.quaternion.multiply(rot("x", g(j) * RAD));
    });

    // ---- legs: a foot stays where it was put down until the body has moved on, then it takes a step ------------------------
    const gx = (group.current.position.x - position[0]) / scale, gz = (group.current.position.z - position[2]) / scale;
    const home = (s) => { const r = restP["foot" + s]; return v.set(r.x * 1.12, 0, r.z + (s === "L" ? 0.02 : -0.02)).applyAxisAngle(AX.y, face).add(v2.set(gx, 0, gz)); };
    R.feet ??= Object.fromEntries(["L", "R"].map((s) => { const h = home(s).clone(); return [s, { x: h.x, z: h.z, yaw: face, k: 1 }]; }));
    const { L: FL, R: FR } = R.feet, err = (s, f) => { const h = home(s); return Math.hypot(h.x - f.x, h.z - f.z) + Math.abs(face - f.yaw) * 0.11; };
    if (FL.k >= 1 && FR.k >= 1) {
      const el = err("L", FL), er = err("R", FR), s = el > er ? "L" : "R", e = Math.max(el, er);
      if (e > 0.055) { const f = R.feet[s]; Object.assign(f, { k: 0, x0: f.x, z0: f.z, y0: f.yaw, for: THREE.MathUtils.clamp(0.36 - e * 0.5, 0.15, 0.34), high: Math.min(0.075, 0.025 + e * 0.22) }); }
    }
    const stride = Math.hypot(FL.x - FR.x, FL.z - FR.z), drop = 0.012 + Math.max(0, stride - 0.24) * 0.16;
    const sway = (shift * 0.014 + (FL.k < 1 ? -0.016 : 0) + (FR.k < 1 ? 0.016 : 0));
    R.sway = damp(R.sway ?? 0, sway, 5, dt); R.drop = damp(R.drop ?? drop, drop, 8, dt);
    scene.position.set(R.sway + pose[AT.body + 15], -R.drop + pose[AT.body + 16] + inh * 0.0015, pose[AT.body + 17]);
    for (const s of "LR") {
      const f = R.feet[s], U = "thigh" + s, K = "shin" + s, F = "foot" + s; let high = 0, roll = 0;
      if (f.k < 1) {
        f.k = Math.min(1, f.k + dt / f.for); const e = smooth(f.k), h = home(s);
        f.x = f.x0 + (h.x - f.x0) * e; f.z = f.z0 + (h.z - f.z0) * e; f.yaw = f.y0 + (face - f.y0) * e; high = Math.sin(f.k * Math.PI) * f.high; roll = Math.sin(f.k * Math.PI * 2) * 0.28;
      }
      const hip = place(U), L1 = restP[K].distanceTo(restP[U]), L2 = restP[F].distanceTo(restP[K]);
      const goal = new V(f.x - gx, 0, f.z - gz).applyAxisAngle(AX.y, -face); goal.y = restP[F].y + high; goal.sub(scene.position);
      d.copy(goal).sub(hip); const dist = Math.min((L1 + L2) * 0.9995, d.length()), along = (L1 * L1 - L2 * L2 + dist * dist) / (2 * dist); d.normalize();
      v2.set(Math.sin(f.yaw - face), 0, Math.cos(f.yaw - face)); v2.addScaledVector(d, -v2.dot(d)).normalize();
      v3.copy(hip).addScaledVector(d, along).addScaledVector(v2, Math.sqrt(Math.max(0, L1 * L1 - along * along)));
      const th = new Q().setFromUnitVectors(restDir[U], v.copy(v3).sub(hip).normalize()); drive(U, th.multiply(restQ[U])); place(K);
      const si = new Q().setFromUnitVectors(restDir[K], v.copy(hip).addScaledVector(d, dist).sub(v3).normalize()); drive(K, si.multiply(restQ[K]));
      drive(F, rot("y", f.yaw - face).multiply(rot("x", roll)).multiply(restQ[F]));
    }
    morphs.forEach((o) => Object.entries(o.morphTargetDictionary).forEach(([n, i]) => (o.morphTargetInfluences[i] = morph[n] ?? 0)));
    scene.updateMatrixWorld(true);

    // ---- decision light: amber, in the open palm or at the tip of the pointing finger. Nowhere else is he amber. -------------
    const at = { L: sceneState.handL, R: sceneState.handR };
    for (const s of "LR") { bones["mid1" + s].getWorldPosition(at[s]); v.copy(arms[s][3]).applyAxisAngle(AX.y, face).multiplyScalar(0.085 * scale); at[s].add(v); }
    const tip = bones["tip" + R.side]; tip.localToWorld(sceneState.tip.set(0, 0.03, 0));
    const flash = sceneState.flash, duty = Math.max(pose[AT.orb] * (here === 0 || R.yes > 0.02 ? 1 : 0), pk);
    v.copy(at.R).lerp(sceneState.tip, pk); group.current.worldToLocal(v); v.y += Math.sin(t * 2.1) * 0.006 * (1 - pk);
    orb.current.position.copy(v);
    orb.current.scale.setScalar((1 + Math.sin(t * 2.1) * 0.05 + flash * 0.5 * (1 - R.yes)) * Math.max(0.001, duty) * (1 - pk * 0.45) * (1 - R.yes * 0.45));
    orbLight.current.intensity = (5 + flash * 7) * duty;
  });

  return (
    <group ref={group} position={position} scale={scale}
      onClick={() => { if (sceneState.approve < 0 && sceneState.t < 0.6) sceneState.approve = 0; }}>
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
