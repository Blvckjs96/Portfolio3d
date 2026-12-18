import { useEffect, useId, useMemo, useRef, useState } from "react";
import { motion, useMotionValue, useSpring } from "framer-motion";

// Real refraction, not a flat blur: every glass element builds a displacement map from the signed
// distance of its own rounded rectangle (content near the bezel is pulled from further inside, like
// light bending through a thick edge), splits it into three slightly different scales for red, green
// and blue (dispersion), and paints a separate specular rim from the same edge normals.
// SVG url() inside backdrop-filter works in Chromium; elsewhere the CSS falls back to blur + rim.
const SUPPORTS =
  typeof CSS !== "undefined" && CSS.supports?.("backdrop-filter", "url(#a)") && CSS.supports?.("backdrop-filter", "url(#a) blur(1px)");

const TONES = {
  teal: { tint: "rgba(120,235,240,0.07)", rim: [190, 250, 255], bounce: [51, 194, 204] },
  amber: { tint: "rgba(245,165,36,0.12)", rim: [255, 226, 170], bounce: [245, 165, 36] },
  neutral: { tint: "rgba(255,255,255,0.05)", rim: [255, 255, 255], bounce: [150, 190, 200] },
};

function build(w, h, r, bezel, tone) {
  const S = 0.5; // map resolution relative to the element
  const mw = Math.max(8, Math.round(w * S)), mh = Math.max(8, Math.round(h * S));
  const disp = document.createElement("canvas"); disp.width = mw; disp.height = mh;
  const spec = document.createElement("canvas"); spec.width = mw; spec.height = mh;
  const dg = disp.getContext("2d"), sg = spec.getContext("2d");
  const di = dg.createImageData(mw, mh), si = sg.createImageData(mw, mh);
  const rr = Math.min(r, w / 2, h / 2), hw = w / 2, hh = h / 2;
  const L = [-0.62, -0.78]; // light from the upper left
  for (let y = 0; y < mh; y++) {
    for (let x = 0; x < mw; x++) {
      const px = (x + 0.5) / S - hw, py = (y + 0.5) / S - hh; // centred, in element pixels
      const qx = Math.abs(px) - (hw - rr), qy = Math.abs(py) - (hh - rr);
      const ox = Math.max(qx, 0), oy = Math.max(qy, 0);
      const sdf = Math.min(Math.max(qx, qy), 0) + Math.hypot(ox, oy) - rr; // < 0 inside
      const inside = -sdf;
      let nx, ny;
      if (qx > 0 && qy > 0) { const l = Math.hypot(qx, qy) || 1; nx = (qx / l) * Math.sign(px); ny = (qy / l) * Math.sign(py); }
      else if (qx > qy) { nx = Math.sign(px); ny = 0; } else { nx = 0; ny = Math.sign(py); }
      const i = (y * mw + x) * 4;
      const t = Math.min(1, Math.max(0, inside / bezel));
      const m = inside < 0 ? 0 : Math.pow(1 - t, 2.2);
      di.data[i] = 128 - nx * m * 127; di.data[i + 1] = 128 - ny * m * 127; di.data[i + 2] = 128; di.data[i + 3] = 255;
      // specular rim: sharp line at the very edge + soft falloff, bright where the edge faces the light
      const facing = nx * L[0] + ny * L[1];
      const edge = inside < 0 ? 0 : Math.exp(-inside / (bezel * 0.16)) + 0.5 * Math.exp(-inside / 1.4);
      const hi = Math.max(0, facing) * edge, lo = Math.max(0, -facing) * edge * 0.45;
      si.data[i] = TONES[tone].rim[0] * hi + TONES[tone].bounce[0] * lo;
      si.data[i + 1] = TONES[tone].rim[1] * hi + TONES[tone].bounce[1] * lo;
      si.data[i + 2] = TONES[tone].rim[2] * hi + TONES[tone].bounce[2] * lo;
      si.data[i + 3] = Math.min(255, (hi * 0.95 + lo * 0.8) * 255);
    }
  }
  dg.putImageData(di, 0, 0); sg.putImageData(si, 0, 0);
  return { disp: disp.toDataURL(), spec: spec.toDataURL() };
}

export default function LiquidGlass({
  as = "div", className = "", style, radius = 24, bezel = 20, tone = "teal", tilt = 6, refract = true, blur = 16, float = false, morph = false, contentClassName = "", children, ...rest
}) {
  const id = "lg" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const ref = useRef(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const rx = useSpring(useMotionValue(0), { stiffness: 140, damping: 16 });
  const ry = useSpring(useMotionValue(0), { stiffness: 140, damping: 16 });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let timer;
    const ro = new ResizeObserver(([e]) => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const { width, height } = e.contentRect;
        setSize((s) => (Math.abs(s.w - width) > 2 || Math.abs(s.h - height) > 2 ? { w: Math.round(width), h: Math.round(height) } : s));
      }, 90);
    });
    ro.observe(el);
    return () => { clearTimeout(timer); ro.disconnect(); };
  }, []);

  const maps = useMemo(() => (size.w > 8 && size.h > 8 ? build(size.w, size.h, radius, bezel, tone) : null), [size, radius, bezel, tone]);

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
  const useRefract = refract && SUPPORTS && maps;
  const shift = bezel * 1.8;
  return (
    <M
      ref={ref}
      className={`lg ${/\b(fixed|absolute|sticky)\b/.test(className) ? "" : "relative"} ${float ? "lg-float" : ""} ${morph ? "lg-morph" : ""} ${className}`}
      data-tone={tone}
      style={{ "--r": `${radius}px`, rotateX: tilt ? rx : 0, rotateY: tilt ? ry : 0, transformPerspective: 900, ...style }}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      {...rest}
    >
      {useRefract && (
        <svg width="0" height="0" aria-hidden="true" style={{ position: "absolute" }}>
          <filter id={id} x="0" y="0" width={size.w} height={size.h} filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
            <feImage href={maps.disp} x="0" y="0" width={size.w} height={size.h} preserveAspectRatio="none" result="m" />
            <feDisplacementMap in="SourceGraphic" in2="m" scale={shift * 0.9} xChannelSelector="R" yChannelSelector="G" result="dr" />
            <feColorMatrix in="dr" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="cr" />
            <feDisplacementMap in="SourceGraphic" in2="m" scale={shift} xChannelSelector="R" yChannelSelector="G" result="dg" />
            <feColorMatrix in="dg" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="cg" />
            <feDisplacementMap in="SourceGraphic" in2="m" scale={shift * 1.12} xChannelSelector="R" yChannelSelector="G" result="db" />
            <feColorMatrix in="db" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="cb" />
            <feBlend in="cr" in2="cg" mode="screen" result="rg" />
            <feBlend in="rg" in2="cb" mode="screen" />
          </filter>
        </svg>
      )}
      <span
        className="lg-body"
        aria-hidden="true"
        style={useRefract ? { backdropFilter: `url(#${id}) blur(${blur}px) saturate(1.7) brightness(1.12)`, WebkitBackdropFilter: `url(#${id}) blur(${blur}px) saturate(1.7) brightness(1.12)` } : undefined}
      />
      {maps && <span className="lg-spec" aria-hidden="true" style={{ backgroundImage: `url(${maps.spec})` }} />}
      <span className="lg-glare" aria-hidden="true" />
      <span className={`lg-content ${contentClassName}`}>{children}</span>
    </M>
  );
}
