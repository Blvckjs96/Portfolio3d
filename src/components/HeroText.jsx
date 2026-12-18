import { motion } from "framer-motion";

const variants = {
  hidden: { opacity: 0, y: 16 },
  visible: { opacity: 1, y: 0 },
};

const Reveal = ({ delay, className, children, as: Tag = "p" }) => {
  const M = motion[Tag];
  return (
    <M className={className} variants={variants} initial="hidden" animate="visible" transition={{ delay, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}>
      {children}
    </M>
  );
};

const HeroText = () => (
  <div className="z-10 mt-24 text-center md:mt-40 md:text-left c-space max-w-3xl [text-shadow:0_1px_10px_rgba(0,0,0,0.85)]">
    <Reveal delay={0.2} className="console-label text-aqua">
      Jason Nguyen · Texas
    </Reveal>
    <Reveal as="h1" delay={0.35} className="mt-4 text-4xl font-semibold leading-[1.05] tracking-tight text-balance sm:text-5xl md:text-7xl">
      Full-stack developer building AI that asks before it acts.
    </Reveal>
    <Reveal delay={0.55} className="mt-6 text-base text-neutral-300 sm:text-lg text-pretty max-w-xl mx-auto md:mx-0">
      Web and desktop apps with AI inside them: retrieval over documents, voice and streaming chat. AI proposes, a person decides, then the software acts.
    </Reveal>
    <motion.div
      className="flex flex-wrap justify-center gap-3 mt-8 md:justify-start"
      variants={variants}
      initial="hidden"
      animate="visible"
      transition={{ delay: 0.75, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
    >
      <a href="#hiring" className="px-5 py-3 rounded-md bg-radial from-lavender to-royal hover-animation">
        Hiring
      </a>
      <a href="#work-with-me" className="px-5 py-3 border rounded-md border-white/25 bg-black/30 backdrop-blur hover:bg-white/10 duration-200">
        Work with me
      </a>
      <a href="#projects" className="px-3 py-3 text-neutral-300 underline underline-offset-4 hover:text-white">
        See projects
      </a>
    </motion.div>
  </div>
);

export default HeroText;
