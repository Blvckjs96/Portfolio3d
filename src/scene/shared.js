import * as THREE from "three";
import { useMemo } from "react";

// Teal = AI / system. Amber = the human approval moment, nothing else.
export const TEAL = "#33c2cc";
export const AMBER = "#f5a524";
export const BG = "#0b0e0f";

// Colours above 1.0 stay HDR through the composer, so only these pass the bloom threshold.
export const glow = (hex, k = 2.6) => new THREE.Color(hex).multiplyScalar(k);
export const TEAL_GLOW = glow(TEAL);
export const AMBER_GLOW = glow(AMBER, 3);

export const SPACING = 24; // distance between scroll stations along -z
export const stageZ = (i) => -SPACING * i;

// Shared mutable state, written by the camera rig and the approval click, read inside useFrame loops.
export const sceneState = { t: 0, approve: -1, focus: null, handR: new THREE.Vector3(), handL: new THREE.Vector3() };

export const smooth = (x) => x * x * (3 - 2 * x);
export const clamp01 = (x) => Math.min(1, Math.max(0, x));

// 2D canvas label texture: no font download, no extra asset.
export function useLabel(text, { w = 512, h = 128, color = "#a9f3f8", size = 54, bg = null, center = false } = {}) {
  return useMemo(() => {
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const g = c.getContext("2d");
    if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
    g.fillStyle = color;
    g.font = `500 ${size}px "Geist Mono", ui-monospace, Menlo, monospace`;
    g.textBaseline = "middle";
    if (center) g.textAlign = "center";
    g.fillText(text, center ? w / 2 : 16, h / 2);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, [text, w, h, color, size, bg, center]);
}

export function screenTexture(title, { tag = "", accent = TEAL } = {}) {
  const w = 1024, h = 560;
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const g = c.getContext("2d");
  const grad = g.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, "#0d1517"); grad.addColorStop(1, "#13272b");
  g.fillStyle = grad; g.fillRect(0, 0, w, h);
  g.strokeStyle = accent; g.globalAlpha = 0.35; g.lineWidth = 3; g.strokeRect(24, 24, w - 48, h - 48);
  g.globalAlpha = 1;
  g.fillStyle = "#f2f4f5";
  g.font = '600 78px "Funnel Display", system-ui, sans-serif';
  g.textBaseline = "alphabetic";
  g.fillText(title, 64, 190);
  g.fillStyle = accent; g.font = '500 30px "Geist Mono", ui-monospace, monospace';
  g.fillText(tag.toUpperCase(), 64, 250);
  g.fillStyle = accent; g.globalAlpha = 0.25;
  [330, 380, 430].forEach((y, i) => g.fillRect(64, y, 720 - i * 160, 16));
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.wrapS = THREE.RepeatWrapping; // the screens are read from inside the arc: un-mirror
  tex.repeat.x = -1;
  return tex;
}
