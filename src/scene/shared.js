import { useEffect, useMemo } from "react";
import * as THREE from "three";

// Teal = AI / system. Amber = the human approval moment, nothing else.
export const TEAL = "#33c2cc";
export const AMBER = "#f5a524";
export const BG = "#05090c";

// Colours above 1.0 stay HDR through the composer, so only these pass the bloom threshold.
export const glow = (hex, k = 2.6) => new THREE.Color(hex).multiplyScalar(k);
export const TEAL_GLOW = glow(TEAL);
export const AMBER_GLOW = glow("#ff9a24", 3.4);

// One place, one Jason. Each chapter is another bearing (az) of the same hall around him; stages are
// laid out facing the camera in his own frame: feet at y = 0, 7.9 units tall, x to the right of the screen.
export const LAYOUT = {
  desktop: { jason: { position: [1.95, -3.75, -0.4], scale: 4.25 } },
  mobile: { jason: { position: [1.5, -3.3, -0.4], scale: 5.2 } },
};
export const UNIT = 4.25; // character scale the stage coordinates are written for
export const CHAPTERS = ["home", "projects", "about", "experience", "contact"];
export const AZ = [0, 0.62, 1.22, 1.86, 2.48];

// Shared mutable state, written by the camera rig and the gestures, read inside useFrame loops.
export const sceneState = {
  t: 0, hold: 0, az: 0, approve: -1, focus: null, point: null, flash: 0,
  px: 0, py: 0, // where the visitor leans: mouse on desktop, tilt or a slow drift on phones; always damped
  handR: new THREE.Vector3(), handL: new THREE.Vector3(), tip: new THREE.Vector3(), // world: both palms, the tip of the pointing finger
};
export const weight = (i) => smooth(clamp01(1 - Math.abs(sceneState.t - i) * 1.7));

export const smooth = (x) => x * x * (3 - 2 * x);
export const clamp01 = (x) => Math.min(1, Math.max(0, x));

// 2D canvas texture, painted once now and once more when the web fonts have arrived.
export function useCanvasTexture(w, h, paint) {
  const tex = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return t;
  }, [w, h]);
  useEffect(() => {
    let live = true;
    const draw = () => {
      if (!live) return;
      const g = tex.image.getContext("2d");
      g.clearRect(0, 0, w, h); paint(g, w, h); tex.needsUpdate = true;
    };
    draw();
    document.fonts?.load('600 40px "Funnel Display"').then(() => document.fonts.load('500 40px "Geist Mono"')).then(draw, () => {});
    return () => { live = false; };
  }, [tex, w, h, paint]);
  return tex;
}
export const DISPLAY = '"Funnel Display", system-ui, sans-serif';
export const MONO = '"Geist Mono", ui-monospace, Menlo, monospace';
// Shade under the words on a 3D pane: beams cross behind the pane, never through the text.
export function shade(g, w, h, a = 0.55) {
  g.save(); g.filter = "blur(26px)"; g.fillStyle = `rgba(3,14,18,${a})`; g.beginPath(); g.roundRect(34, 34, w - 68, h - 68, 60); g.fill(); g.restore();
}
export function wrapText(g, text, x, y, width, line, max = 9) {
  let row = "", n = 0;
  for (const word of text.split(" ")) {
    if (row && g.measureText(row + " " + word).width > width) { g.fillText(row, x, y + n++ * line); row = word; if (n >= max) return n; } else row = row ? row + " " + word : word;
  }
  g.fillText(row, x, y + n++ * line);
  return n;
}

// Studio light for glass and chrome: soft bands only, so nothing recognisable is ever reflected.
let studioTex;
export function studio() {
  if (studioTex) return studioTex;
  const c = document.createElement("canvas");
  c.width = 512; c.height = 256;
  const g = c.getContext("2d"), sky = g.createLinearGradient(0, 0, 0, 256);
  [[0, "#f4feff"], [0.2, "#a9eef2"], [0.4, "#1f7f89"], [0.52, "#0a1c22"], [0.7, "#2b2560"], [1, "#0b1a20"]].forEach(([o, col]) => sky.addColorStop(o, col));
  g.fillStyle = sky; g.fillRect(0, 0, 512, 256);
  [[120, 70, 110, "rgba(255,255,255,0.75)"], [390, 150, 120, "rgba(139,124,255,0.5)"], [250, 190, 110, "rgba(51,194,204,0.45)"]].forEach(([x, y, r, col]) => {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, col); gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 512, 256);
  });
  studioTex = new THREE.CanvasTexture(c);
  studioTex.mapping = THREE.EquirectangularReflectionMapping; studioTex.colorSpace = THREE.SRGBColorSpace;
  return studioTex;
}

export const faceUniforms = (w, h) => ({ hover: { value: 0 }, sweep: { value: 0 }, flash: { value: 0 }, show: { value: 1 }, size: { value: new THREE.Vector2(w, h) } });

// the page sits above the canvas: a press on a link or button must not also reach the glass behind it
export const onGlass = (e) => !e.nativeEvent.target.closest?.("a,button,input,textarea,label,dialog");
