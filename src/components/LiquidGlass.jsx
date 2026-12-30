import { useRef } from "react";
import { motion, useMotionValue, useSpring } from "framer-motion";
import { GlassLayer } from "../lib/liquid-glass/glass-layer";
import { useStage } from "../lib/stage";

// Glass for everything on the page itself. The lens is github.com/bilalgursen/liquid-glass (MIT, copied
// verbatim, licence beside it): one WebGL2 renderer draws every surface and bends the live scene behind it.
// Frost and tint are ours, set so text stays readable while the hall moves. Without WebGL2, or on a device the scene is too much for, .lg-body blurs in CSS.
// The rim bends, the face only frosts: bend depth and curve are the library's own card values.
const OPTICS = {
  tintColor: "#06151a", borderColor: "#c8fbff", borderAlpha: 0.42, borderWidth: 0.95,
  bendMode: "radial", bendDepth: 0.7, bendCurve: 12, frostMix: 1, frostEdge: 1, saturation: 1.5,
  refraction: 1, dispersion: 0, magnify: 0, light: 0, cursorLight: false, shadow: 0,
};

export default function LiquidGlass({
  as = "div", className = "", style, radius = 24, tilt = 6, blur = 18, tint = 0.62, float = false, contentClassName = "", children, ...rest
}) {
  const ref = useRef(null);
  const lean = useStage("lean");
  const rx = useSpring(useMotionValue(0), { stiffness: 140, damping: 16 });
  const ry = useSpring(useMotionValue(0), { stiffness: 140, damping: 16 });
  const onMove = (e) => {
    const el = ref.current;
    if (!el) return;
    const b = el.getBoundingClientRect();
    const px = (e.clientX - b.left) / b.width, py = (e.clientY - b.top) / b.height;
    el.style.setProperty("--mx", `${px * 100}%`);
    el.style.setProperty("--my", `${py * 100}%`);
    if (tilt) { ry.set((px - 0.5) * tilt * 2); rx.set(-(py - 0.5) * tilt * 2); }
  };
  const onLeave = () => { rx.set(0); ry.set(0); };

  const M = motion[as];
  return (
    <M
      ref={ref}
      data-glass-host=""
      className={`lg ${/\b(fixed|absolute|sticky)\b/.test(className) ? "" : "relative"} ${float ? "lg-float" : ""} ${className}`}
      style={{ "--r": `${radius}px`, rotateX: tilt ? rx : 0, rotateY: tilt ? ry : 0, transformPerspective: 900, ...style }}
      onUpdate={() => ref.current?.dispatchEvent(new Event("glass-measure"))} // animated padding or scale: no resize event tells the lens
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      {...rest}
    >
      <GlassLayer disabled={lean} material="clear" live swell={false} blur={blur} tint={tint} optics={OPTICS} />
      <span className="lg-body" aria-hidden="true" />
      <span className="lg-glare" aria-hidden="true" />
      <span className={`lg-content ${contentClassName}`}>{children}</span>
    </M>
  );
}
