import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { LiveFiber, Slab } from "./Glass";
import Halo from "./Halo";
import { NODES, drawIcon } from "../lib/icons";
import photo from "../assets/about/jason.jpg";
import { AZ, CORE, MONO, TEAL, TEAL_GLOW, faceUniforms, sceneState, studio, useCanvasTexture, power, weight, TEXT } from "./shared";

// the shield stands behind the plane he works in (z = 12): his hands pass in front of it, never through it
const DESKTOP = { shield: [0.5, 5.3, 10.2], s: 1.29, photo: [4.0, 6.0, 11.4], ps: 1, globe: [4.6, 9.4, 3.2], gs: 2.9 };
const MOBILE = { shield: [0.63, 6.64, 10.2], s: 0.93, photo: [-4.0, 9.7, 10.4], ps: 0.9, globe: [2.4, 10, 3.2], gs: 2.9 };

// ---- shield: nested outlines of light around a clear glass plate --------------------------------------
const outline = (k) => {
  const s = new THREE.Shape();
  s.moveTo(0, 1.42 * k); s.bezierCurveTo(0.4 * k, 1.2 * k, 0.75 * k, 1.1 * k, 1.1 * k, 1.08 * k);
  s.bezierCurveTo(1.14 * k, -0.2 * k, 0.75 * k, -1.0 * k, 0, -1.45 * k); s.bezierCurveTo(-0.75 * k, -1.0 * k, -1.14 * k, -0.2 * k, -1.1 * k, 1.08 * k);
  s.bezierCurveTo(-0.75 * k, 1.1 * k, -0.4 * k, 1.2 * k, 0, 1.42 * k);
  return s;
};
function Shield({ position, scale }) {
  const g = useRef(), mats = useRef([]);
  const { plate, lines, check } = useMemo(() => {
    const plate = new THREE.ExtrudeGeometry(outline(1.16), { depth: 0.1, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 5, curveSegments: 40 }); plate.center();
    const tube = (k, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(outline(k).getSpacedPoints(120).slice(0, -1).map((p) => new THREE.Vector3(p.x, p.y, 0)), true, "centripetal"), 220, r, 6, true);
    return {
      plate, lines: [[1.2, 0.016], [1.02, 0.007], [0.86, 0.007], [0.7, 0.007], [0.5, 0.024]].map(([k, r]) => tube(k, r)),
      check: new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-0.21, 0.02], [-0.13, -0.065], [-0.055, -0.15], [-0.045, -0.15], [0.09, 0.03], [0.22, 0.2]].map(([x, y]) => new THREE.Vector3(x, y, 0)), false, "centripetal"), 40, 0.026, 8),
    };
  }, []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime, w = power(1);
    g.current.rotation.y = -0.18 + Math.sin(t * 0.4) * 0.16; g.current.position.y = position[1] + Math.sin(t * 0.7) * 0.08; g.current.scale.setScalar(scale);
    mats.current.forEach((m, i) => m && m.color.copy(TEAL_GLOW).multiplyScalar((i === 0 || i >= 4 ? 0.85 : 0.22 + 0.3 * Math.max(0, Math.sin(t * 1.6 - i * 0.9))) * w));
  });
  return (
    <group ref={g} position={position}>
      <mesh geometry={plate} layers={1} raycast={() => null}><meshPhysicalMaterial color="#e6feff" transmission={1} thickness={0.7} roughness={0.05} ior={1.4} dispersion={4} envMap={studio()} envMapIntensity={0.45} specularIntensity={0.3} /></mesh>
      {[...lines, check].map((geo, i) => <mesh key={i} geometry={geo} position={[0, i === 5 ? 0.03 : 0, 0.14]} raycast={() => null}><meshBasicMaterial ref={(el) => (mats.current[i] = el)} color={TEAL_GLOW} toneMapped={false} /></mesh>)}
      <Halo color={TEAL} size={3.4} opacity={0.22} position={[0, 0, -0.3]} />
    </group>
  );
}

// ---- the turning globe of the original site, as points of light behind everything ------------------------
const GLOBE = {
  vertexShader: `attribute float land; uniform float px; varying float a;
    void main(){ vec4 m = modelViewMatrix * vec4(position, 1.); vec3 n = normalize(normalMatrix * position); float f = dot(n, normalize(-m.xyz));
      a = land * (smoothstep(-.1, .5, f) * .9 + .1) + (1. - land) * .05; gl_Position = projectionMatrix * m; gl_PointSize = px * (land > .5 ? .062 : .04) / -m.z; }`,
  fragmentShader: "uniform float show; varying float a; void main(){ vec2 p = gl_PointCoord - .5; float d = length(p); if (d > .5) discard; gl_FragColor = vec4(vec3(.22, .86, .92) * a * show * smoothstep(.5, .2, d) * 1.1, 1.); }",
};
const RIM = {
  vertexShader: "varying vec3 n, e; void main(){ vec4 m = modelViewMatrix * vec4(position, 1.); n = normalize(normalMatrix * normal); e = normalize(-m.xyz); gl_Position = projectionMatrix * m; }",
  fragmentShader: "uniform float show; varying vec3 n, e; void main(){ float f = 1. - min(1., abs(dot(normalize(n), normalize(e)))); gl_FragColor = vec4(vec3(.16, .72, .80) * (pow(f, 5.) * .8 + .012) * show, 1.); }",
};
// One entry per thing named in the stack sentence on the page; generic line icons, no brand logos.
const STACK = [["terminal", "Python"], ["braces", "TypeScript"], ["atom", "React"], ["server", "Node.js"], ["zap", "FastAPI"], ["database", "PostgreSQL"], ["leaf", "MongoDB"], ["boxes", "ChromaDB"], ["layers", "Redis"]];
function Tech({ kind, label, angle, ring }) {
  const s = useRef();
  const paint = useMemo(() => (c, w) => {
    const g = c.createRadialGradient(w / 2, 96, 40, w / 2, 96, 126); g.addColorStop(0, "rgba(3,14,18,.92)"); g.addColorStop(0.62, "rgba(3,14,18,.82)"); g.addColorStop(1, "rgba(3,14,18,0)"); c.fillStyle = g; c.fillRect(0, 0, w, 192); // orbit lines pass behind the label
    drawIcon(c, NODES[kind], w / 2 - 56, 14, 112, "#7cecf3", 1.6); c.font = `500 34px ${MONO}`; c.textAlign = "center"; c.fillStyle = "#c9f6f9"; c.fillText(label, w / 2, 172); }, [kind, label]);
  const tex = useCanvasTexture(256, 192, paint);
  useFrame(({ clock }) => {
    const a = angle + clock.elapsedTime * ring.speed, x = Math.cos(a) * ring.r, z = Math.sin(a) * ring.r;
    s.current.position.set(x, 0, z);
    s.current.material.opacity = (0.6 + 0.4 * THREE.MathUtils.smoothstep(z, -ring.r * 0.6, ring.r * 0.5)) * weight(1);
  });
  return <sprite ref={s} renderOrder={2} scale={[0.36, 0.27, 1]} raycast={() => null}><spriteMaterial map={tex} transparent depthWrite={false} toneMapped={false} /></sprite>;
}
// same pace on both rings and one shared set of slots, so two names never land on each other
const ORBITS = [{ r: 1.32, speed: 0.13, tilt: [0.95, 0, 0.16] }, { r: 1.62, speed: 0.13, tilt: [0.75, 0, -0.2] }];
function Globe({ position, scale }) {
  const spin = useRef(), dots = useRef(), rim = useRef();
  const [geo] = useState(() => new THREE.BufferGeometry());
  const uniforms = useMemo(() => ({ px: { value: 900 }, show: { value: 1 } }), []), rimU = useMemo(() => ({ show: { value: 1 } }), []);
  useEffect(() => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
      const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(img, 0, 0);
      const px = g.getImageData(0, 0, c.width, c.height).data, N = 15000, pos = new Float32Array(N * 3), land = new Float32Array(N);
      for (let i = 0; i < N; i++) {
        const y = 1 - (2 * (i + 0.5)) / N, r = Math.sqrt(1 - y * y), a = i * 2.39996323, x = Math.cos(a) * r, z = Math.sin(a) * r;
        pos.set([x, y, z], i * 3);
        const u = (Math.atan2(x, z) / (2 * Math.PI) + 0.5) % 1, v = Math.acos(y) / Math.PI;
        land[i] = px[(Math.min(c.height - 1, Math.floor(v * c.height)) * c.width + Math.floor(u * c.width)) * 4] > 127 ? 1 : 0;
      }
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("land", new THREE.BufferAttribute(land, 1));
    };
    img.src = "/assets/land.png";
    return () => { img.onload = null; };
  }, [geo]);
  useFrame(({ clock, size, gl, camera }) => {
    spin.current.rotation.y = clock.elapsedTime * 0.12 + 1.2;
    const u = dots.current.material.uniforms; u.px.value = ((size.height * gl.getPixelRatio()) / (2 * Math.tan((camera.fov * Math.PI) / 360))) * scale * spin.current.parent.parent.matrixWorld.getMaxScaleOnAxis() / scale; u.show.value = power(1);
    rim.current.material.uniforms.show.value = u.show.value;
  });
  return (
    <group position={position} scale={scale}>
      <group ref={spin}><points ref={dots} geometry={geo} frustumCulled={false} raycast={() => null}><shaderMaterial args={[{ ...GLOBE, uniforms }]} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} /></points></group>
      <mesh ref={rim} raycast={() => null}><sphereGeometry args={[1.0, 48, 48]} /><shaderMaterial args={[{ ...RIM, uniforms: rimU }]} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} /></mesh>
      {ORBITS.map((o, k) => (
        <group key={k} rotation={o.tilt}>
          <mesh rotation={[Math.PI / 2, 0, 0]} raycast={() => null}><torusGeometry args={[o.r, 0.0022, 6, 160]} /><meshBasicMaterial color={new THREE.Color(TEAL).multiplyScalar(0.8)} transparent opacity={0.6} depthWrite={false} toneMapped={false} /></mesh>
          {STACK.map(([kind, label], i) => i % 2 === k && <Tech key={label} kind={kind} label={label} ring={o} angle={(i / STACK.length) * Math.PI * 2} />)}
        </group>
      ))}
    </group>
  );
}

// ---- his real photo behind glass ----------------------------------------------------------------------------
const PW = 2.9, PH = 3.7;
function Photo({ position, scale }) {
  const g = useRef(), pic = useRef();
  const [img, setImg] = useState(null);
  useEffect(() => { const i = new Image(); i.onload = () => setImg(i); i.src = photo; return () => { i.onload = null; }; }, []);
  const paint = useMemo(() => (c, w, h) => {
    if (!img) return;
    c.beginPath(); c.roundRect(18, 18, w - 36, h - 36, 34); c.clip();
    const k = Math.max(w / img.width, h / img.height); c.drawImage(img, (w - img.width * k) / 2, (h - img.height * k) * 0.25, img.width * k, img.height * k);
    const sh = c.createLinearGradient(0, h * 0.72, 0, h); sh.addColorStop(0, "rgba(3,12,15,0)"); sh.addColorStop(1, "rgba(3,12,15,.8)"); c.fillStyle = sh; c.fillRect(0, 0, w, h);
    c.font = `500 34px ${TEXT}`; c.fillStyle = "#e9fbfc"; c.fillText("Jason Nguyen", 56, h - 64);
  }, [img]);
  const tex = useCanvasTexture(696, 888, paint);
  const uniforms = useMemo(() => faceUniforms(PW, PH), []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime, w = power(1);
    g.current.position.set(position[0], position[1] + Math.sin(t * 0.55) * 0.07, position[2]); g.current.rotation.set(-sceneState.py * 0.05, (position[0] > 0 ? -0.2 : 0.16) + sceneState.px * 0.08, 0); g.current.scale.setScalar(scale);
    uniforms.show.value = w; uniforms.sweep.value = Math.sin(t * 0.35) * 0.5; pic.current.material.color.setScalar(0.25 + 0.57 * w);
  });
  return (
    <group ref={g} position={position}>
      <Slab chapter={1} w={PW} h={PH} uniforms={uniforms}><mesh ref={pic} position={[0, 0, 0.074]} raycast={() => null}><planeGeometry args={[PW - 0.1, PH - 0.1]} /><meshBasicMaterial map={tex} color="#c8d2d4" transparent depthWrite={false} /></mesh></Slab>
    </group>
  );
}

// Light runs from the core to the shield to the photo: a system, its guard, and the person in charge of both.
export default function AboutStage({ isMobile }) {
  const L = isMobile ? MOBILE : DESKTOP;
  const at = useMemo(() => [L.shield, L.photo, L.globe].map((p) => new THREE.Vector3(...p).applyAxisAngle(new THREE.Vector3(0, 1, 0), AZ[1])), [L]);
  const beat = useMemo(() => ({ s: 0 }), []);
  useFrame(({ clock }) => { beat.s = clock.elapsedTime % 5.4; if (sceneState.here === 1) sceneState.energy = Math.max(0, Math.sin(beat.s * 1.16)) * 0.6; });
  const link = (from) => (u) => { u.head.value = (beat.s - from) / 1.2; u.tint.value.copy(TEAL_GLOW).multiplyScalar(0.8 * weight(1)); };
  return (
    <group>
      <Globe position={L.globe} scale={L.gs} />
      <Shield position={L.shield} scale={L.s} />
      <Photo position={L.photo} scale={L.ps} />
      <group rotation={[0, -AZ[1], 0]}>
        <LiveFiber from={CORE} to={at[0]} lift={-0.8} back={0} width={0.24} drive={link(1.2)} />
        <LiveFiber from={at[0]} to={at[1]} lift={-1.2} back={0} width={0.2} drive={link(2.4)} />
        <LiveFiber from={CORE} to={at[2]} lift={0.4} back={0} width={0.2} drive={link(0)} />
      </group>
    </group>
  );
}
