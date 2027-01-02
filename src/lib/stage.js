import { useSyncExternalStore } from "react";
import { hasWebGL } from "./webgl";

// What the page and the canvas both need to know. No three.js in here, so sections stay light.
// flat: no 3D on this device, or the visitor asked the system for less motion. The page carries everything.
// lean: the scene runs too slowly here (quality in scene/shared.js) or there is no GPU, so the page's glass is its CSS look. The lens is WebGL too.
const gpu = hasWebGL();
let state = { flat: !gpu || window.matchMedia("(prefers-reduced-motion: reduce)").matches, lean: !gpu, project: -1, year: 0 };
const subs = new Set();
export const getStage = () => state;
export const setStage = (patch) => { state = { ...state, ...patch }; subs.forEach((f) => f()); };
export const useStage = (key) => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => state[key]);

// the short name of a project: on its button and on the strip its screen shows from behind another
export const shortName = (title) => title.replace(/ (POS System|Interactive)$/, "");

// the case study: the page says where the glass has to land (pixels), the canvas carries the words along with the glass
export const caseRect = { current: null, el: null };

// the years: the canvas moves the page's text along with the glass box it belongs to; drag is how far a finger has pulled the boxes
export const expCard = { els: [], drag: 0 };

// the line he says at the handshake; line and at (performance.now) are an answer to a visitor's question, said over it for a while
export const speech = { el: null, line: "", at: 0 };
