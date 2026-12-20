import { useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { SHAKE } from "./acting";
import { TEAL_GLOW, clamp01, smooth } from "./shared";

// The visitor's hand: his own right arm turned half round, made of light. Only the hand and the forearm are drawn, fading toward the lens.
const LIGHT = {
  vertexShader: `#include <common>
    #include <skinning_pars_vertex>
    varying vec3 n, e, b;
    void main(){
      #include <skinbase_vertex>
      #include <beginnormal_vertex>
      #include <skinnormal_vertex>
      #include <defaultnormal_vertex>
      #include <begin_vertex>
      #include <skinning_vertex>
      #include <project_vertex>
      n = normalize(transformedNormal); e = -mvPosition.xyz; b = (bindMatrix * vec4(position, 1.)).xyz; }`,
  fragmentShader: `uniform vec3 tint; uniform float show, skin; varying vec3 n, e, b;
    void main(){ if (b.x > mix(0., -.19, skin)) discard; float f = 1. - abs(dot(normalize(n), normalize(e)));
      gl_FragColor = vec4(tint * (.13 + pow(f, 1.8) * .95), show * .88 * mix(1., smoothstep(.42, .12, b.y), skin)); }`, // the skin mesh holds his face as well: only the arm is kept
};
const PALM = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

export default function Visitor({ scene, rig, clockOf }) {
  const { body, pairs, uniforms } = useMemo(() => {
    const body = clone(scene), uniforms = { tint: { value: TEAL_GLOW.clone() }, show: { value: 0 } }, pairs = [];
    const light = (skin, more) => new THREE.ShaderMaterial({ ...LIGHT, uniforms: { ...uniforms, skin: { value: skin } }, toneMapped: false, ...more });
    const meshes = [];
    body.traverse((o) => { if (o.isBone) pairs.push([o, scene.getObjectByName(o.name)]); if (o.isMesh) meshes.push(o); });
    meshes.forEach((o) => {
      const { name } = o.material, skin = +(name === "skin"); o.visible = skin > 0 || name === "hand"; o.raycast = () => null; o.frustumCulled = false; if (!o.visible) return;
      o.renderOrder = 21; o.material = light(skin, { transparent: true, depthWrite: false });
      const under = new THREE.SkinnedMesh(o.geometry, light(skin, { transparent: true, colorWrite: false })); under.bind(o.skeleton, o.bindMatrix); under.position.copy(o.position); under.quaternion.copy(o.quaternion); under.scale.copy(o.scale); under.renderOrder = 20; under.raycast = () => null; under.frustumCulled = false; o.parent.add(under); // depth first, so fingers behind fingers stay hidden
    });
    return { body, pairs, uniforms };
  }, [scene]);
  useFrame(() => {
    const at = clockOf(), k = smooth(clamp01((at - SHAKE.come) / (SHAKE.clasp - SHAKE.come))) * (1 - smooth(clamp01((at - SHAKE.free) / (SHAKE.gone - SHAKE.free)))), R = rig.current;
    body.visible = k > 0.002 && !!R; if (!body.visible) return;
    pairs.forEach(([o, from]) => { o.position.copy(from.position); o.quaternion.copy(from.quaternion); o.scale.copy(from.scale); });
    // both palms meet where his is: a half turn around that point. Before and after, the hand waits a little closer to the lens
    PALM.copy(R.pos.handR).lerp(R.bones.mid1R.position.clone().applyQuaternion(R.cur.handR).add(R.pos.handR), 0.62).addScaledVector(R.palmR, 0.028);
    body.quaternion.setFromAxisAngle(UP, Math.PI); body.position.set(2 * PALM.x, 0, 2 * PALM.z + (1 - k) * 0.34).add(scene.position);
    uniforms.show.value = k;
  });
  return <primitive object={body} visible={false} />;
}
