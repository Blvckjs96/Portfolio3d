import { useEffect, useRef, useState } from "react";
import { motion, useInView, useReducedMotion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import LiquidGlass from "./LiquidGlass";
import Icon from "./Icon";

const ROLES = ["agent harnesses", "RAG systems", "full-stack AI products"];

// Typed and erased a letter at a time. It has a line to itself, so its width never moves anything else. Off screen it rests: the scene needs the frames.
const RoleTyping = () => {
  const [{ i, n, back }, set] = useState({ i: 0, n: 0, back: false });
  const line = useRef(null), seen = useInView(line), still = useReducedMotion(); // still: the first role stays written, nothing types
  useEffect(() => {
    if (!seen || still) return;
    const full = n === ROLES[i].length;
    const next = back ? (n ? { i, n: n - 1, back } : { i: (i + 1) % ROLES.length, n: 0, back: false }) : full ? { i, n, back: true } : { i, n: n + 1, back };
    const id = setTimeout(() => set(next), back ? (n ? 35 : 350) : full ? 1800 : 75);
    return () => clearTimeout(id);
  }, [i, n, back, seen, still]);
  return (
    <p ref={line} className="mt-2 text-sm leading-[1.5] whitespace-nowrap font-mono text-neutral-300 lg:mt-5 lg:text-base xl:text-xl">
      <span className="sr-only">I build {ROLES.join(", ")}</span>
      <span aria-hidden="true">I build <span className="text-aqua">{still ? ROLES[0] : ROLES[i].slice(0, n)}</span>{seen && !still && <span className="caret" />}</span>
    </p>
  );
};

const v = { hidden: { opacity: 0, y: 16 }, visible: { opacity: 1, y: 0 } };
const Reveal = ({ delay, className, children, as: Tag = "p" }) => {
  const M = motion[Tag];
  return <M className={className} variants={v} initial="hidden" animate="visible" transition={{ delay, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}>{children}</M>;
};

const HeroText = () => (
  <LiquidGlass className="z-10 mt-[5.25rem] w-full max-w-[34rem] lg:max-w-[26rem] xl:max-w-[34rem] lg:mt-36 mx-auto lg:mx-0" radius={36} tilt={3} float>
    <div className="px-5 py-4 lg:p-9">
      <Reveal delay={0.1} className="hidden items-center gap-2 px-3 py-1 text-sm lg:inline-flex rounded-full border border-white/15 bg-white/5 text-neutral-200">
        <span className="w-2 h-2 rounded-full bg-aqua" aria-hidden="true" />
        Available for new projects
      </Reveal>
      <Reveal as="h1" delay={0.25} className="text-[1.6rem] font-semibold leading-[1.08] tracking-tight text-balance lg:mt-5 lg:text-4xl xl:text-5xl">
        Full-stack developer building AI that <span className="text-aqua">asks before it acts.</span>
      </Reveal>
      <Reveal as="div" delay={0.4}><RoleTyping /></Reveal>
      <Reveal delay={0.55} className="mt-2 text-[0.82rem] leading-snug lg:leading-normal text-neutral-300 text-pretty lg:mt-5 lg:text-base">
        A strong model needs a strong harness. I build the layer that orchestrates it, checks its work and asks a person to approve, so the model can do more while people stay in charge.
      </Reveal>
      <motion.div className="mt-3 lg:mt-7" variants={v} initial="hidden" animate="visible" transition={{ delay: 0.7, duration: 0.5 }}>
        <LiquidGlass as="a" href="#contact" radius={999} blur={10} tint={0.45} tilt={8} className="lg-btn">
          Work with me <Icon icon={ArrowRight} size={18} tone="plain" />
        </LiquidGlass>
      </motion.div>
      <p className="hidden mt-6 text-sm font-mono text-neutral-300 lg:block">React · Node.js · TypeScript · LLMs</p>
    </div>
  </LiquidGlass>
);

export default HeroText;
