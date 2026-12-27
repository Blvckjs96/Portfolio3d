import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { KTX2Loader } from "three/examples/jsm/loaders/KTX2Loader.js";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { AZ, STAND, STEP, UNIT, awayFrom, clamp01, lap, ride, sceneState, smooth, weight } from "./shared";
import { ACTS, AT, MORPHS, OPEN, POINTING, RATE, RELAXED, SIZE, SUBJECTS, SWIPE, clipTime, loadMotion, sample, swipe } from "./acting";
import { addTalk, paintMouth, sayOpen } from "./mouth";
import Visitor from "./Visitor";
import { expCard, getStage, speech } from "../lib/stage";

const ktx2 = new KTX2Loader().setTranscoderPath("/basis/");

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

// where he belongs at chapter time u: along the ring around the core, in his own metres
const onWay = (stands, u, out) => {
  const t = lap(u), i = Math.floor(t), f = t - i, A = stands[i].jason, B = stands[(i + 1) % stands.length].jason;
  return out.set(A[0] + (B[0] - A[0]) * f, 0, A[1] + (B[1] - A[1]) * f).applyAxisAngle(AX.y, STEP * t).divideScalar(UNIT);
};
// the shirt as an ellipse around the spine, in metres: an arm goes round it, never through it. How far outside a point must move.
const SHIRT = { x: 0.208, z: 0.178, hem: 0.82, top: 1.34 };
const clear = (p, r, out) => {
  const a = SHIRT.x + r, b = SHIRT.z + r, k = Math.hypot(p.x / a, p.z / b), fade = clamp01((SHIRT.top - p.y) / 0.08) * clamp01((p.y - SHIRT.hem) / 0.06);
  return k >= 1 || k < 1e-4 || !fade ? 0 : out.set(p.x, 0, p.z).multiplyScalar((1 / k - 1) * fade).length();
};
// a shoe that rolls: up on its toe behind him (pitch > 0), down on its heel in front (pitch < 0). Where that puts the ankle, forward and up
const rollOf = (a) => { const h = 0.102, z = a > 0 ? -0.2 : 0.065; return [z * Math.cos(a) + h * Math.sin(a) - z, -z * Math.sin(a) + h * Math.cos(a) - h]; };
const turnTo = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
// how far the left foot stands to the left of the right one, for a body that faces yaw
const apart = ({ L, R }, yaw) => (L.x - R.x) * Math.cos(yaw) - (L.z - R.z) * Math.sin(yaw);
const signed = (a, b, axis) => Math.atan2(a.clone().cross(b).dot(axis), a.dot(b));

function Jason({ isMobile }) {
  const gl = useThree((s) => s.gl);
  const { scene: src } = useGLTF("/models/jason.glb", false, true, (loader) => loader.setKTX2Loader(ktx2.detectSupport(gl)));
  const scene = useMemo(() => addTalk(clone(src)), [src]);
  const group = useRef();
  const rig = useRef(null);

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

    const mats = {}, morphs = [], open = { value: 0 };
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
      if (o.morphTargetDictionary?.talk !== undefined) o.material = mats.mouth ??= paintMouth(mats[nm].clone(), open);
      if (o.morphTargetDictionary) morphs.push(o);
    });

    const fingers = [];
    for (const s of "LR") FINGERS.forEach((f, n) => { for (let j = 0; j < 3; j++) { const b = scene.getObjectByName(`${f}${j + 1}${s}`); fingers.push({ b, rest: (b.userData.rest ??= b.quaternion.clone()), at: AT["hand" + s] + n * 4, j, thumb: f === "thb", m: s === "L" ? 1 : -1 }); } });
    const v = ACTS[0][0].v.slice();
    rig.current = { bones, restQ, restP, restDir, cur, pos, morphs, open, fingers, v, want: v.slice(), a: v.slice(), b: v.slice(), off: new Float32Array(SIZE), eased: 1, since: ACTS.map(() => 0), motion: null, beat: ACTS.map(() => 0), chapter: 0, until: 0, blinkAt: 2.5, blinkStart: -1, blinkFor: 0.16, breath: 0, gaze: { yaw: 0, pitch: 0, hy: 0, hp: 0, until: 0, i: 0, mx: 0, my: 0, moved: -9, jx: 0, jy: 0 }, feet: null, side: "L", point: 0, yes: 0, way: null, pull: { at: -9, dir: 1 } };
    const R = rig.current;
    loadMotion().then((m) => (R.motion = m), () => {}); // without the clips he still acts, only with fewer beats
  }, [scene]);

  const tmp = useMemo(() => ({ q0: new Q(), q: new Q(), v: new V(), v2: new V(), v3: new V(), v4: new V(), p: new V(), un: new Q(), push: new V(), e: new V(), o: new V(), look: new V(), d: new V(), reach: new V(0.8, 0.1, 0.5), arm: { L: [0, 1, 2, 3].map(() => new V()), R: [0, 1, 2, 3].map(() => new V()) } }), []);

  useFrame((state, step) => {
    const R = rig.current;
    if (!R) return;
    const { bones, restQ, restP, restDir, cur, pos, morphs, v: pose, want, gaze: G } = R;
    const dt = Math.min(step, 0.1), t = state.clock.elapsedTime, { project, year, sent = 0 } = getStage();
    const { q, v, v2, v3, v4, p, look, d } = tmp, near = (i) => sceneState.here === i, position = group.current.position, scale = UNIT;
    const ci = Math.floor(sceneState.t) % ACTS.length, cf = smooth(sceneState.t % 1), { here } = sceneState, stands = STAND[isMobile ? "mobile" : "desktop"];

    // ---- where he is: on the ring at sceneState.t, which the camera shares. Inside a chapter every beat has a spot of its own.
    const W = (R.way ??= { p: new V(), v: new V(), off: new V(), drift: new V(), to: new V(), spot: new V(), face: null, go: 0, hang: 0, was: 0, push: 0, lead: 0, list: 0 });
    const beat = ACTS[here][R.beat[here]], calm = clamp01(1 - awayFrom(here) * 3.2), small = isMobile ? 0.45 : 1, frank = isMobile && here === 2; // on a phone the screens hang above and below him: he faces the visitor
    W.spot.set(beat.spot[0] * small, 0, beat.spot[1] * small); if (project >= 0 && here === 2) W.spot.set(-0.6 * small, 0, 0.8);
    W.spot.multiplyScalar(calm / UNIT).applyAxisAngle(AX.y, sceneState.az);
    for (let n = 0; n < 2; n++) { const h = dt / 2; v.copy(W.spot).sub(W.off).multiplyScalar(14).addScaledVector(W.drift, -7.5).clampLength(0, 2.2); W.drift.addScaledVector(v, h); W.off.addScaledVector(W.drift, h); }
    onWay(stands, sceneState.t, W.p); W.v.copy(onWay(stands, sceneState.t + 0.004, W.to)).sub(onWay(stands, sceneState.t - 0.004, v));
    const sent_ = sceneState.dir, heading = Math.atan2(W.v.x * sent_, W.v.z * sent_); W.v.multiplyScalar(sceneState.v / 0.008).add(W.drift); W.p.add(W.off);
    const speed = Math.hypot(W.v.x, W.v.z); W.walk = sceneState.going; W.go = damp(W.go, W.walk ? smooth(clamp01((speed - 0.15) / 0.5)) : 0, 9, dt); W.hang = Math.max(W.go, damp(W.hang, sceneState.dir ? 1 : 0, 7, dt)); // his arms hang while he turns round, too
    const [cx, , cz] = stands[here].cam, lens = v.set(cx, 0, cz).applyAxisAngle(AX.y, AZ[here]).divideScalar(UNIT), ahead = Math.atan2(lens.x - W.p.x, lens.z - W.p.z) + beat.turn * calm * (frank ? 0 : 1);
    const want_ = sent_ ? heading : W.go > 0.02 ? ahead + turnTo(ahead, Math.atan2(W.v.x, W.v.z)) * W.go : ahead;
    W.face ??= want_; { // he turns at a person's pace, and only as far as his planted feet allow: the left one stays on the left
      const by = THREE.MathUtils.clamp(turnTo(W.face, want_) * (1 - Math.exp(-7 * dt)), -4.2 * dt, 4.2 * dt), to = R.feet ? apart(R.feet, W.face + by) : 9;
      if (to > restP.footL.x * 0.84 || to >= apart(R.feet, W.face)) W.face += by;
    }
    const face = W.face, toTurn = turnTo(face, want_); sceneState.facing = sent_ ? smooth(clamp01((Math.cos(toTurn) - 0.1) / 0.6)) : 1;
    group.current.position.set(W.p.x * UNIT, 0, W.p.z * UNIT); group.current.rotation.y = face; sceneState.jason.copy(group.current.position);
    group.current.updateWorldMatrix(true, false); scene.updateWorldMatrix(false, false);

    const drive = (name, desired) => {
      const par = PARENT[name];
      bones[name].quaternion.copy(q.copy(par ? cur[par] : restQ[name]).invert().multiply(desired)); // local = parentRoot^-1 * desired
      cur[name].copy(desired);
    };
    const turned = (name) => cur[name].clone().multiply(restQ[name].clone().invert());                // how far a bone has left its rest
    const place = (name) => { const par = PARENT[name]; return pos[name].copy(restP[name]).sub(restP[par]).applyQuaternion(turned(par)).add(pos[par]); };
    pos.hips.copy(restP.hips);

    // ---- the server has the message: the checkpoint turns amber and they shake on it ------------------------------------
    if (sceneState.approve >= 0) { sceneState.approve += dt / 4.2; if (sceneState.approve > 1) sceneState.approve = -1; }
    const agreed = sent !== R.sent && (R.sent !== undefined || sent); R.sent = sent; if (agreed) { sceneState.approve = 0; R.agreed = t; }
    sceneState.flash = sceneState.approve >= 0 ? Math.sin(Math.min(1, sceneState.approve) * Math.PI) : 0;
    // another year was picked, or the boxes are being pulled: his hand draws them along
    if (year !== R.year) { if (R.year !== undefined) { R.pull.at = t; R.pull.dir = Math.sign(year - R.year); } R.year = year; }
    const ps = (t - R.pull.at) / 1.05, drag = expCard.drag, pulled = here !== 3 ? 0 : drag ? 1 : ps < 1 ? smooth(clamp01(Math.min(ps * 7, (1 - ps) * 4))) : 0;
    R.pulled = damp(R.pulled ?? 0, pulled, drag ? 8 : 16, dt); R.pullX = damp(R.pullX ?? 0, drag ? THREE.MathUtils.clamp(drag, -1, 1) : R.pull.dir * Math.cos(smooth(clamp01((ps - 0.16) / 0.6)) * Math.PI), 14, dt);

    // ---- which beat of the chapter he is in; a new chapter starts at its first one ---------------------------
    const M = R.motion;
    const play = (i, n) => {
      R.beat[i] = n; R.since[i] = t; R.eased = 0;
      const { clip, time: [lo, hi] } = ACTS[i][n];
      R.until = t + (clip ? (M ? clipTime(M, clip) - 0.5 : 0) : lo + Math.random() * (hi - lo));
    };
    if (here !== R.chapter) { R.chapter = here; play(here, here ? 0 : 1); }
    else if (!R.on && M) { R.on = true; play(here, 0); }
    else if (agreed && here === 4) play(4, 0);
    else if (W.walk) { R.since[here] += dt; R.until += dt; } // a gesture begins once he has arrived
    else if (t > R.until) { const next = (R.beat[here] + 1) % ACTS[here].length; play(here, !next && (here === 4 || (!here && Math.random() < 0.6)) ? 1 : next); } // he greets once, now and then again; he shakes hands once
    const read = (i, out) => {
      const P = ACTS[i][R.beat[i]], at = t - R.since[i];
      out.set(P.v);
      if (M) sample(M, P.clip ?? "relax", P.clip ? at : t * 0.9, out, { arms: !!P.clip, body: 0.22, loop: !P.clip }); // only a breath of the recording: he stands straight
      P.live?.(out, t, M && P.clip ? at / clipTime(M, P.clip) : 0, at);
      return out;
    };
    const A = read(ci, R.a), B = read((ci + 1) % ACTS.length, R.b);
    for (let i = 0; i < SIZE; i++) want[i] = A[i] + (B[i] - A[i]) * cf;
    if (R.pulled > 0.002) { const S = swipe(R.pullX); for (let i = 0; i < 12; i++) want[i] += (S[i] - want[i]) * R.pulled; for (let i = AT.handL; i < AT.handL + 21; i++) want[i] += (SWIPE[i] - want[i]) * R.pulled; for (let i = AT.face; i < AT.head; i++) want[i] += (SWIPE[i] - want[i]) * R.pulled * 0.7; }
    // a beat starts from wherever the last one left him and carries the difference off, so nothing ever snaps
    if (!R.eased) for (let i = 0; i < SIZE; i++) R.off[i] = pose[i] - want[i];
    R.eased = Math.min(1, R.eased + dt / 0.62); const left = 1 - smooth(R.eased) - 0.05 * Math.sin(R.eased * Math.PI) ** 2 * R.eased; // quick, a touch past, settled
    for (let i = 0; i < SIZE; i++) pose[i] = damp(pose[i], want[i] + R.off[i] * left, RATE[i], dt);

    // ---- attention: what was chosen, what the pointer does, otherwise whatever matters in this chapter --------
    const told = near(3) && t - R.pull.at > 1.0 && t - R.pull.at < 4.6, aim = (project >= 0 && near(2)) || told ? sceneState.point : null; // he points at a project, and presents a year with an open hand
    if (pulled && sceneState.point) G.follow = t;
    if (Math.hypot(state.pointer.x - G.mx, state.pointer.y - G.my) > 0.03) { G.mx = state.pointer.x; G.my = state.pointer.y; G.moved = t; }
    if (t > G.until) { G.until = t + 1.3 + Math.random() * 2.6; G.i = Math.floor(Math.random() * 12); G.jx = (Math.random() - 0.5) * 0.07; G.jy = (Math.random() - 0.5) * 0.05; }
    const S = SUBJECTS[here];
    if (aim && (project >= 0 || t - R.pull.at < 2.6)) look.copy(aim); else if (here === 3 && t - (G.follow ?? -9) < 0.3) look.copy(sceneState.point); else if (sent_ && Math.abs(toTurn) > 0.35) look.set(Math.sin(heading), 0, Math.cos(heading)).multiplyScalar(20).add(position).setY(5.5); else if (W.go > 0.6) look.copy(G.i % 3 ? v.copy(W.v).normalize().multiplyScalar(20).add(position).setY(5.5) : state.camera.position); else if (beat.eye || frank) look.copy(state.camera.position);
    else if (sceneState.focus) look.copy(sceneState.focus);
    else if (t - G.moved < 1.6) look.set(G.mx, G.my, 0.5).unproject(state.camera).sub(state.camera.position).normalize().multiplyScalar(9).add(state.camera.position);
    else if (G.i % 4 === 3) look.copy(state.camera.position);
    else look.fromArray(S[G.i % S.length]).applyAxisAngle(AX.y, AZ[here]);
    scene.worldToLocal(look);
    d.copy(look).sub(restP.head);
    const yaw = THREE.MathUtils.clamp(Math.atan2(d.x, d.z), -0.95, 0.95) + G.jx, pitch = THREE.MathUtils.clamp(Math.atan2(d.y, Math.hypot(d.x, d.z)), -0.4, 0.4) + G.jy;
    if (Math.abs(yaw - G.yaw) > 0.5 && R.blinkStart < 0 && t > (G.blinked ?? 0) + 1) { R.blinkAt = t; G.blinked = t; }      // a large glance starts with a blink
    G.yaw = damp(G.yaw, yaw, 13, dt); G.pitch = damp(G.pitch, pitch, 13, dt);                                          // the eyes go first,
    G.hy = damp(G.hy, yaw, sent_ ? 6.5 : 3.4, dt); G.hp = damp(G.hp, pitch, 3.4, dt);                                                // the head follows

    // ---- spine: breath, the lean of the pose, weight moving from leg to leg --------------------------------------
    // walking: the hip goes forward with its leg and drops on the side that is in the air, the shoulders answer the other way;
    // he leans into a start and against a stop, and the chest leads a turn the hips have still to make
    const swing = R.swing ?? 0; W.push = damp(W.push, THREE.MathUtils.clamp((speed - W.was) / Math.max(dt, 0.004) * 0.03, -0.06, 0.09), 5, dt); W.was = speed;
    W.lead = damp(W.lead, THREE.MathUtils.clamp(toTurn * 0.4, -0.3, 0.3), 6, dt); W.list = damp(W.list, W.go * (R.feet ? (R.feet.R.k < 1 ? 0.05 : 0) - (R.feet.L.k < 1 ? 0.05 : 0) : 0), 10, dt);
    const breath = pose[AT.breath], [lx, ly, lz] = [pose[AT.lean] + W.go * 0.03 - 0.035 + W.push, pose[AT.lean + 1] + swing * 0.6 + W.lead, pose[AT.lean + 2] - W.list * 0.9];
    R.breath += dt * (1.15 + breath * 0.4);
    const inh = Math.sin(R.breath - 0.5 * Math.sin(R.breath)), shift = Math.sin(t * 0.31) * 0.6 + Math.sin(t * 0.53 + 2) * 0.4;
    const bend = (i, k = 1, ky = k) => { v.fromArray(pose, AT.body + i * 3); v.x *= k; v.y *= ky; v.z *= k; const w = v.length(); return w > 1e-5 ? new Q().setFromAxisAngle(v.divideScalar(w), w) : new Q(); };
    const hips = rot("y", swing * -0.35).multiply(rot("z", W.list)).multiply(bend(0)), low = hips.clone().multiply(bend(1)), high = low.clone().multiply(bend(2)), nape = high.clone().multiply(bend(3, 0.6, 0.3)), top = nape.clone().multiply(bend(4, 0.6, 0.3));
    drive("hips", hips.clone().multiply(restQ.hips)); place("spine");
    drive("spine", rot("z", lz + shift * 0.012).multiply(rot("y", ly * 0.5 + G.hy * 0.08)).multiply(rot("x", lx * 0.6 - inh * 0.006 * breath)).multiply(low).multiply(restQ.spine)); place("chest");
    drive("chest", rot("z", lz * 1.2 - shift * 0.008).multiply(rot("y", ly + G.hy * 0.2)).multiply(rot("x", lx - inh * 0.022 * breath)).multiply(high).multiply(restQ.chest)); place("neck");
    // the head looks where he looks: of the body under it only a part comes through
    const still = (b, k) => b.slerp(tmp.q0, k), hx = -G.hp * 0.72 - pose[AT.head] + 0.03, hz = pose[AT.head + 1] + Math.sin(t * 0.47) * 0.015;
    drive("neck", rot("y", G.hy * 0.45).multiply(rot("z", hz * 0.4)).multiply(rot("x", lx * 0.6 + hx * 0.4)).multiply(still(nape, 0.35)).multiply(restQ.neck)); place("head");
    drive("head", rot("y", G.hy * 0.8).multiply(rot("z", hz)).multiply(rot("x", hx + inh * 0.006)).multiply(still(top, 0.5)).multiply(restQ.head));

    // ---- face ---------------------------------------------------------------------------------------------------------
    if (R.blinkStart < 0 && t > R.blinkAt) { R.blinkStart = t; R.blinkFor = 0.15 + pose[AT.lid] * 0.3; R.blinkAt = t + (Math.random() < 0.16 ? 0.32 : 2 + Math.random() * 3.6); }
    let lid = 0;
    if (R.blinkStart >= 0) { const c = (t - R.blinkStart) / R.blinkFor; if (c >= 1) R.blinkStart = -1; else lid = Math.sin(Math.sqrt(c) * Math.PI); }
    const morph = { blink: Math.max(lid, pose[AT.lid] + Math.max(0, -G.pitch) * 0.35), lookX: THREE.MathUtils.clamp((G.yaw - G.hy * 0.8) * 2.4, -1, 1), lookY: THREE.MathUtils.clamp((G.pitch + hx) * 2.2, -1, 1) };
    MORPHS.forEach((n, i) => (morph[n] = clamp01(pose[AT.face + i] * (0.93 + 0.07 * Math.sin(t * 0.9 + i * 2)))));
    morph.talk = R.open.value = Math.max(R.talk ?? 0, (morph.smile - 0.75) * 1.25); // a broad smile parts the lips over the upper teeth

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
      if (W.hang > 0.01 && pulled < 0.5) { // walking: the arm swings from the shoulder against the legs, the elbow gives on the way forward
        const sw = THREE.MathUtils.clamp((R.swing ?? 0) * -sg * 1.35, -0.42, 0.42), el = sw + 0.22 + Math.max(0, sw) * 0.5, k = W.hang;
        to.lerp(v.set(sg * 0.085, -0.287 * Math.cos(sw) - 0.2 * Math.cos(el), 0.287 * Math.sin(sw) + 0.2 * Math.sin(el)), k); pole.lerp(v.set(sg * 0.2, -0.2, -1), k); fingers.lerp(v.set(0, -Math.cos(el + 0.1), Math.sin(el + 0.1)), k); palm.lerp(v.set(-sg, 0, -0.1), k);
      }
      if (s === R.side && pk > 0.002) { const r = tmp.reach; to.lerp(v.copy(r).multiplyScalar(told ? 0.37 : 0.44), pk); fingers.normalize().lerp(r, pk); palm.normalize().lerp(told ? v.set(-sg * 0.2, 0.75, 0.6) : v.set(-sg * 0.25, -0.9, 0.35), pk); pole.normalize().lerp(v.set(sg * 0.5, -0.9, -0.2), pk); }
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
      const un = tmp.un.copy(body).invert();
      for (let n = 0; n < 5; n++) { // keep the forearm and the hand outside the shirt
        let worst = 0, at = 0; tmp.push.set(0, 0, 0);
        for (const k of [0.3, 0.6, 1, 1.5]) {
          const e = tmp.e.copy(v3).lerp(v4, Math.min(1, k)); if (k > 1) e.addScaledVector(fingers, 0.09);
          const deep = clear(e.sub(pos.chest).applyQuaternion(un).add(restP.chest), k > 1 ? 0.022 : 0.05, tmp.o); if (deep > worst) { worst = deep; at = k; tmp.push.copy(tmp.o); }
        }
        if (worst < 0.002) break;
        tmp.push.applyQuaternion(body); goal.addScaledVector(tmp.push, at < 1 ? 1.1 : 1); if (at < 1) pole.addScaledVector(tmp.push, 5).normalize();
        solve(v);
      }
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
      if (s === "R") (R.palmR ??= new V()).copy(palm).addScaledVector(fingers, -palm.dot(fingers)).normalize();
      const restPalm = new V(-sg, 0, 0);
      const twist = signed(restPalm.clone().applyQuaternion(fore).projectOnPlane(f).normalize(), palm.clone().projectOnPlane(f).normalize(), f);
      [["twistA", 0.45], ["twistB", 0.88]].forEach(([n, w]) => drive(n + s, new Q().setFromAxisAngle(f, twist * w).multiply(fore).multiply(restQ[n + s])));
      pos[H].copy(v4);
      drive(H, basis(fingers, palm).multiply(basis(restDir[H], restPalm).invert()).multiply(restQ[H]));
      morph["raise" + s] = smooth(clamp01((restDir[U].angleTo(u) - 0.436) / 1.309));
      morph["bend" + s] = smooth(clamp01(bend / 1.745));
    };
    arm("L"); arm("R");
    const pointing = AT["hand" + R.side], shape = near(3) ? OPEN : POINTING;
    R.fingers.forEach(({ b, rest, at, j, thumb, m }) => {
      const g = (i) => { const n = at + i, o = n - pointing; const base = pose[n] + (RELAXED[(n - AT.handL) % 21] - pose[n]) * W.hang * (pulled < 0.5 ? 0.9 : 0); return pk > 0 && o >= 0 && o < 21 ? base + (shape[o] - base) * pk : base; };
      b.quaternion.copy(rest);
      if (!j) { if (thumb) b.quaternion.multiply(rot("y", g(4) * RAD * m)); b.quaternion.multiply(rot("z", g(3) * RAD * m)); }
      // never quite still: every finger breathes at a pace of its own, the little one most
      const n = ((at - AT.handL) % 21) / 4, life = (Math.sin(t * (0.9 + n * 0.17) + at) + Math.sin(t * (0.37 + n * 0.11) + at * 2.3)) * (thumb ? 1 : 1.6 + n * 0.5) * (j === 2 ? 0.5 : 1);
      b.quaternion.multiply(rot("x", (g(j) + life) * RAD));
    });

    // ---- legs. Standing, a foot stays where it was put down until the body has moved on, then it takes a step.
    // Walking, one clock drives both: 60% of a stride on the ground, heel first, off the toe, then through the air to where he will be.
    const gx = W.p.x, gz = W.p.z, on = W.walk && speed > 0.12, stride = 2 * THREE.MathUtils.clamp(0.27 + speed * 0.19, 0.3, 0.6), T = 0.6;
    const home = (s) => { const r = restP["foot" + s]; return v.set(r.x * (1.02 - W.go * 0.45), 0, r.z).applyAxisAngle(AX.y, face).add(v2.set(gx, 0, gz)); };
    R.feet ??= Object.fromEntries(["L", "R"].map((s) => { const h = home(s).clone(); return [s, { x: h.x, z: h.z, yaw: face, k: 1, for: 0.3, high: 0.03, roll: 0 }]; }));
    const { L: FL, R: FR } = R.feet, err = (s, f) => { const h = home(s); return Math.hypot(h.x - f.x, h.z - f.z) + Math.abs(turnTo(f.yaw, face)) * 0.12; };
    const lift = (f, time, high) => Object.assign(f, { k: 0, x0: f.x, z0: f.z, y0: f.yaw, for: time, high });
    if (on) {
      const back = (f) => ((gx - f.x) * W.v.x + (gz - f.z) * W.v.z) / speed;
      if (!R.on_) { const l = FL.k < 1 || (FR.k >= 1 && back(FL) >= back(FR)), { k } = l ? FL : FR; R.phase = (l ? T : T - 0.5) + (k < 1 ? k * (1 - T) : 0); } // the foot further behind goes first, and a step already begun goes on from where it is
      const left = R.phase >= 0.5, stand = left ? FR : FL, at = R.phase - (left ? 0.5 : 0); // the one that carries him must not be left behind: the clock catches up with it
      R.phase = (R.phase + (speed / stride) * dt + Math.min(0.12, Math.max(0, stand.k < 1 ? 0 : back(stand) / stride + 0.22 - at) * 14 * dt)) % 1;
    } else if (R.on_) { for (const f of [FL, FR]) if (f.k < 1) lift(f, 0.24, 0.02); }
    else if (FL.k >= 1 && FR.k >= 1) { const el = err("L", FL), er = err("R", FR), s = el > er ? "L" : "R", e = Math.max(el, er); if (e > 0.07) lift(R.feet[s], THREE.MathUtils.clamp(0.40 - e * 0.3, 0.26, 0.38), Math.min(0.06, 0.025 + e * 0.12)); }
    R.on_ = on;
    const sway = W.go * ((FL.k < 1 ? -0.028 : 0) + (FR.k < 1 ? 0.028 : 0)) + (1 - W.go) * (shift * 0.006 + (FL.k < 1 ? -0.014 : 0) + (FR.k < 1 ? 0.014 : 0));
    R.sway = damp(R.sway ?? 0, sway, 8, dt);
    const legs = ["L", "R"].map((s) => {
      const f = R.feet[s], sg = s === "L" ? 1 : -1; let roll = 0, high = 0;
      if (on) {
        const at = (R.phase + (s === "L" ? 0 : 0.5)) % 1;
        if (at >= T) {
          if (f.k >= 1) lift(f, 0, 0); f.k = Math.max(f.k, Math.min(0.999, (at - T) / (1 - T)));
          roll = f.k < 0.1 ? 0.55 : 0.55 - 0.83 * smooth((f.k - 0.1) / 0.9); high = Math.sin(f.k * Math.PI) * 0.035;
        } else { f.k = 1; roll = at < 0.09 ? -0.28 * (1 - at / 0.09) : at > 0.34 ? 0.55 * smooth((at - 0.34) / (T - 0.34)) : 0; }
        roll *= W.go;
      } else if (f.k < 1) { f.k = Math.min(1, f.k + dt / f.for); high = Math.sin(f.k * Math.PI) * f.high; roll = Math.sin(f.k * Math.PI * 2) * 0.16; }
      if (f.k < 1) {
        const e = smooth(f.k), h = home(s), ahead = on ? (1 - f.k) * (1 - T) * stride / speed + (0.22 * stride) / speed : (1 - f.k) * f.for;
        h.x += W.v.x * ahead; h.z += W.v.z * ahead; f.x = f.x0 + (h.x - f.x0) * e; f.z = f.z0 + (h.z - f.z0) * e; f.yaw = f.y0 + turnTo(f.y0, face) * e;
        const push = Math.max(0, restP.footL.x * 0.9 - apart(R.feet, face)) * sg; f.x += push * Math.cos(face); f.z -= push * Math.sin(face); // round the leg he stands on, never through it
      } else { // the body has turned away over a planted foot: it pivots on its ball
        const a = turnTo(f.yaw, face), by = Math.sign(a) * Math.min(Math.max(0, Math.abs(a) - 0.6), 7 * dt), ball = 0.1;
        f.x += (Math.sin(f.yaw) - Math.sin(f.yaw + by)) * ball; f.z += (Math.cos(f.yaw) - Math.cos(f.yaw + by)) * ball; f.yaw += by;
      }
      f.roll = on ? roll : damp(f.roll, roll, 22, dt);
      const [dz, dy] = rollOf(f.roll + (f.tip ?? 0)), way = turnTo(face, f.yaw) + sg * 0.13 * (1 - W.go);
      const goal = new V(f.x - gx, 0, f.z - gz).applyAxisAngle(AX.y, -face); goal.x += Math.sin(way) * dz; goal.z += Math.cos(way) * dz; goal.y = restP["foot" + s].y + high + dy;
      return { s, f, goal, way, hip: place("thigh" + s), L1: restP["shin" + s].distanceTo(restP["thigh" + s]), L2: restP["foot" + s].distanceTo(restP["shin" + s]) };
    });
    { const z = (l) => l.goal.z, a = THREE.MathUtils.clamp(z(legs[0]) - z(legs[1]), -0.6, 0.6); R.swing = damp(R.swing ?? 0, a * W.go * 0.8, 18, dt); }
    // he carries himself tall: the hips are as high as the standing leg lets them be. A foot about to land counts already, so they are down in time,
    // and they ride on a spring: a step lifts and lowers him, it never jolts him
    const px = R.sway + pose[AT.body + 15] * 0.3, pz = 0.012, tall = (k) => Math.min(...legs.map(({ f, goal, hip, L1, L2 }) => (f.k < 0.6 ? 9 : goal.y + Math.sqrt(Math.max(0.01, ((L1 + L2) * k) ** 2 - (goal.x - px - hip.x) ** 2 - (goal.z - pz - hip.z) ** 2)) - hip.y + 0.07 * (1 - smooth(clamp01((f.k - 0.6) / 0.4))))));
    const want_y = tall(0.9945), cap = tall(0.9995);
    if (want_y < 5) {
      R.rise ??= want_y; R.riseV ??= 0;
      [R.rise, R.riseV] = ride(R.rise, R.riseV, want_y, dt);
      if (R.rise > cap) { R.riseV = Math.min(R.riseV, (cap - (R.cap ?? cap)) / Math.max(dt, 0.004)); R.rise = cap; } // a planted leg is never stretched past its length
    }
    R.cap = cap < 5 ? cap : undefined;
    scene.position.set(px, R.rise ?? 0, pz);
    for (const { s, f, goal, way, hip, L1, L2 } of legs) {
      const U = "thigh" + s, K = "shin" + s, F = "foot" + s; goal.sub(scene.position);
      // a knee only hinges: thigh and shin turn about their own length until the hinge lies across the plane the leg bends in
      const aim = (n, to, hinge) => { const a = new Q().setFromUnitVectors(restDir[n], to); return a.premultiply(new Q().setFromAxisAngle(to, signed(tmp.e.copy(AX.x).applyQuaternion(a).projectOnPlane(to), tmp.o.copy(hinge).projectOnPlane(to), to))); };
      for (let pass = 0; pass < 2; pass++) {
        const tip = f.tip ?? 0;
        d.copy(goal).sub(hip); const dist = Math.min((L1 + L2) * 0.9997, d.length()), along = (L1 * L1 - L2 * L2 + dist * dist) / (2 * dist); d.normalize();
        v2.set(Math.sin(way), 0, Math.cos(way)); v2.addScaledVector(d, -v2.dot(d)).normalize();
        v3.copy(hip).addScaledVector(d, along).addScaledVector(v2, Math.sqrt(Math.max(0, L1 * L1 - along * along)));
        v4.copy(v2).cross(d);
        drive(U, aim(U, v.copy(v3).sub(hip).normalize(), v4).multiply(restQ[U])); place(K);
        drive(K, aim(K, v.copy(hip).addScaledVector(d, dist).sub(v3).normalize(), v4).multiply(restQ[K]));
        drive(F, rot("y", way).multiply(rot("x", f.roll + tip)).multiply(restQ[F]));
        if (pass) break;
        // an ankle bends up 20 degrees at most: in the air the toes hang down with the shin, the heel comes up with them, and the leg is solved once more for that
        const hang = f.k < 1 ? Math.max(0, Math.atan2(-(v.x * Math.sin(way) + v.z * Math.cos(way)), -v.y) - 0.3 - f.roll) : 0; f.tip = Math.max(hang, damp(tip, hang, 30, dt));
        if (f.tip === tip) break;
        const [z0, y0] = rollOf(f.roll + tip), [z1, y1] = rollOf(f.roll + f.tip); goal.x += Math.sin(way) * (z1 - z0); goal.z += Math.cos(way) * (z1 - z0); goal.y += y1 - y0;
      }
    }
    morphs.forEach((o) => Object.entries(o.morphTargetDictionary).forEach(([n, i]) => (o.morphTargetInfluences[i] = morph[n] ?? 0)));
    scene.updateMatrixWorld(true);

    // what he says with it, over his head
    R.now = t;
    if (speech.el) {
      const since = t - R.since[4], n = R.beat[4], done = R.agreed !== undefined && t - R.agreed < 9;
      // an answer stays up long enough to read: 3.5 s and 75 ms a letter
      const asked = speech.line && performance.now() - speech.at < 3500 + speech.line.length * 75 ? speech.line : "";
      const text = asked || (n === 0 ? (done ? "It's a deal. I'll read it myself." : "Good to meet you.") : done ? "I'll reply by email." : n === 1 ? "Tell me your idea." : "");
      let show = here === 4 && !W.walk && text && since > 0.35 ? clamp01(weight(4) * 4 - 3) : 0;
      const size = state.size; v.copy(pos.head).add(scene.position); v.y += 0.40; group.current.localToWorld(v).project(state.camera);
      const top = ((1 - v.y) / 2) * size.height;
      if (isMobile && show && top > (speech.el.parentElement.querySelector(".ask")?.getBoundingClientRect().top ?? 1e6) - 12) show = 0; // the question box has scrolled up to him: the fields come first
      R.say = damp(R.say ?? 0, show && text === speech.el.textContent ? 1 : 0, 9, dt); if (text && R.say < 0.03) speech.el.textContent = text;
      // his mouth goes through the line as the bubble comes up
      R.told = R.say > 0.03 ? (R.told ?? 0) + dt : 0; R.talk = damp(R.talk ?? 0, R.say > 0.5 ? sayOpen(speech.el.textContent, R.told - 0.2) * 0.85 : 0, 30, dt);
      speech.el.style.opacity = R.say; speech.el.style.visibility = R.say > 0.01 ? "visible" : "hidden";
      // a long answer is wider than the room beside his head: it stays on the screen, clear of the words on the left and under the menu
      const words = speech.el.parentElement.querySelector(".chapter-text").getBoundingClientRect(), half = speech.el.offsetWidth / 2 + 8;
      const x = Math.min(Math.max(((v.x + 1) / 2) * size.width, (isMobile ? 0 : words.right) + half), size.width - half);
      // on a phone held upright the words and the links sit above him at the same width: the bubble starts under them
      const roof = isMobile && x - half < words.right && words.left < x + half ? Math.max(64, words.bottom + 8) : 64;
      speech.el.style.transform = `translate(${x}px, ${Math.max(top + (1 - R.say) * 8, speech.el.offsetHeight + roof)}px) translate(-50%, -100%)`;
    }

    const at = { L: sceneState.handL, R: sceneState.handR };
    for (const s of "LR") { bones["mid1" + s].getWorldPosition(at[s]); v.copy(arms[s][3]).applyAxisAngle(AX.y, face).multiplyScalar(0.085 * scale); at[s].add(v); }
  });

  // seconds into the handshake, -1 when there is none
  const shaking = () => { const R = rig.current, i = sceneState.here; return R?.way && !R.way.walk && i === R.chapter && ACTS[i][R.beat[i]].shake ? R.now - R.since[i] : -1; };
  return (
    <group ref={group} scale={UNIT}>
      <primitive object={scene} />
      <Visitor scene={scene} rig={rig} clockOf={shaking} />
    </group>
  );
}

export default Jason;
