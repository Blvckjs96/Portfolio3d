import { createElement, useEffect, useRef } from "react";

// Lucide icon with motion: strokes redraw on hover, a light pulse runs along them, the glyph glows teal
// (amber when it marks a decision) and tilts in 3D with the pointer. Effects live in index.css (.ic).
export function GlassDefs() {
  return (
    <svg width="0" height="0" aria-hidden="true" style={{ position: "absolute" }}>
      <defs>
        <linearGradient id="ic-sweep" gradientUnits="userSpaceOnUse" x1="-14" y1="0" x2="10" y2="0">
          <stop offset="0" stopColor="#33c2cc" />
          <stop offset="0.5" stopColor="#ffffff" />
          <stop offset="1" stopColor="#33c2cc" />
          <animateTransform attributeName="gradientTransform" type="translate" values="0 0;30 0" dur="1.3s" repeatCount="indefinite" />
        </linearGradient>
        <linearGradient id="ic-sweep-amber" gradientUnits="userSpaceOnUse" x1="-14" y1="0" x2="10" y2="0">
          <stop offset="0" stopColor="#f5a524" />
          <stop offset="0.5" stopColor="#fff1cf" />
          <stop offset="1" stopColor="#f5a524" />
          <animateTransform attributeName="gradientTransform" type="translate" values="0 0;30 0" dur="1.3s" repeatCount="indefinite" />
        </linearGradient>
      </defs>
    </svg>
  );
}

export default function Icon({ icon, size = 20, strokeWidth = 1.75, tone = "teal", className = "", ...rest }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.querySelectorAll("path,line,circle,ellipse,rect,polyline,polygon").forEach((n) => n.setAttribute("pathLength", "1"));
    const host = el.closest("a,button,[data-icon-host]") || el;
    const move = (e) => {
      const b = el.getBoundingClientRect();
      el.style.setProperty("--ix", (((e.clientX - b.left) / b.width - 0.5) * 2).toFixed(2));
      el.style.setProperty("--iy", (((e.clientY - b.top) / b.height - 0.5) * 2).toFixed(2));
    };
    const leave = () => { el.style.setProperty("--ix", 0); el.style.setProperty("--iy", 0); };
    host.addEventListener("pointermove", move);
    host.addEventListener("pointerleave", leave);
    return () => { host.removeEventListener("pointermove", move); host.removeEventListener("pointerleave", leave); };
  }, []);
  return (
    <span ref={ref} className={`ic ${className}`} data-tone={tone} aria-hidden="true" {...rest}>
      {createElement(icon, { size, strokeWidth })}
    </span>
  );
}
