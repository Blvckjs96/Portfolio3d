import { useSyncExternalStore } from "react";
import { hasWebGL } from "./webgl";

// What the page and the canvas both need to know. No three.js in here, so sections stay light.
let state = { flat: !hasWebGL(), project: -1, year: -1 }; // flat: no 3D on this device, the page carries everything
const subs = new Set();
export const getStage = () => state;
export const setStage = (patch) => { state = { ...state, ...patch }; subs.forEach((f) => f()); };
export const useStage = (key) => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => state[key]);

// written by the open case study, read by the canvas: where the glass has to land, in pixels
export const caseRect = { current: null };
