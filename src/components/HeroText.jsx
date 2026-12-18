import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import LiquidGlass from "./LiquidGlass";
import Icon from "./Icon";

const ROLES = ["agent harnesses", "RAG systems", "full-stack AI products"];

// All roles stack in one grid cell, so the box is as wide as the longest and never shifts the layout.
const RoleMorph = () => {
  const [i, setI] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setI((n) => (n + 1) % ROLES.length), 2600);
    return () => clearInterval(id);
  }, []);
  return (
    <p className="mt-3 text-base font-mono text-neutral-300 sm:mt-5 sm:text-xl" aria-live="off">
      <span>I build </span>
      <span className="role-stack text-aqua">
        {ROLES.map((r, k) => <span key={r} data-on={k === i} aria-hidden={k !== i}>{r}</span>)}
      </span>
    </p>
  );
};

const v = { hidden: { opacity: 0, y: 16 }, visible: { opacity: 1, y: 0 } };
const Reveal = ({ delay, className, children, as: Tag = "p" }) => {
  const M = motion[Tag];
  return <M className={className} variants={v} initial="hidden" animate="visible" transition={{ delay, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}>{children}</M>;
};

const HeroText = () => (
  <LiquidGlass className="z-10 mt-20 w-full max-w-[34rem] md:mt-36 mx-auto md:mx-0" radius={36} bezel={26} blur={14} tilt={3} float morph>
    <div className="p-5 sm:p-9">
      <Reveal delay={0.1} className="inline-flex items-center gap-2 px-3 py-1 text-sm rounded-full border border-white/15 bg-white/5 text-neutral-200">
        <span className="w-2 h-2 rounded-full bg-aqua" aria-hidden="true" />
        Available for new projects
      </Reveal>
      <Reveal as="h1" delay={0.25} className="mt-4 text-[1.85rem] font-semibold leading-[1.08] tracking-tight text-balance sm:mt-5 sm:text-5xl">
        Full-stack developer building AI that <span className="text-aqua">asks before it acts.</span>
      </Reveal>
      <Reveal as="div" delay={0.4}><RoleMorph /></Reveal>
      <Reveal delay={0.55} className="mt-3 text-sm text-neutral-300 text-pretty sm:mt-5 sm:text-base">
        A strong model needs a strong harness. I build the layer that orchestrates it, checks its work and asks a person to approve, so the model can do more while people stay in charge.
      </Reveal>
      <motion.div className="mt-5 sm:mt-7" variants={v} initial="hidden" animate="visible" transition={{ delay: 0.7, duration: 0.5 }}>
        <LiquidGlass as="a" href="#work-with-me" tone="amber" radius={999} bezel={16} blur={3} tilt={8} className="lg-btn">
          Work with me <Icon icon={ArrowRight} size={18} tone="plain" />
        </LiquidGlass>
      </motion.div>
      <p className="hidden mt-6 text-sm font-mono text-neutral-400 sm:block">React · Node.js · TypeScript · LLMs</p>
    </div>
  </LiquidGlass>
);

export default HeroText;
