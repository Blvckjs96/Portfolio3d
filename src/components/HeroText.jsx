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
    <p className="mt-2 text-sm font-mono text-neutral-300 lg:mt-5 lg:text-base xl:text-xl" aria-live="off">
      <span className="leading-[1.5]">I build </span>
      <span className="role-stack text-aqua">
        {ROLES.map((r, k) => <span key={r} data-on={k === i ? "true" : k === (i + ROLES.length - 1) % ROLES.length ? "past" : "next"} aria-hidden={k !== i}>{r}</span>)}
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
  <LiquidGlass className="z-10 mt-[5.25rem] w-full max-w-[34rem] lg:max-w-[26rem] xl:max-w-[34rem] lg:mt-36 mx-auto lg:mx-0" radius={36} tilt={3} float>
    <div className="px-5 py-4 lg:p-9">
      <Reveal delay={0.1} className="hidden items-center gap-2 px-3 py-1 text-sm lg:inline-flex rounded-full border border-white/15 bg-white/5 text-neutral-200">
        <span className="w-2 h-2 rounded-full bg-aqua" aria-hidden="true" />
        Available for new projects
      </Reveal>
      <Reveal as="h1" delay={0.25} className="text-[1.6rem] font-semibold leading-[1.08] tracking-tight text-balance lg:mt-5 lg:text-4xl xl:text-5xl">
        Full-stack developer building AI that <span className="text-aqua">asks before it acts.</span>
      </Reveal>
      <Reveal as="div" delay={0.4}><RoleMorph /></Reveal>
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
