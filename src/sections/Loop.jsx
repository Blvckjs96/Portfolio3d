import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";

const STEPS = [
  { key: "propose", label: "AI proposes", tone: "teal", text: "A draft, a plan or an answer. Nothing has happened yet." },
  { key: "approve", label: "I approve", tone: "amber", text: "I read it and decide. This is the only step that moves things forward." },
  { key: "act", label: "System acts", tone: "teal", text: "Only after approval does the software send, change or run anything." },
];

const TONE = {
  teal: { on: "border-aqua text-aqua", dot: "bg-aqua" },
  amber: { on: "border-amber text-amber", dot: "bg-amber" },
};

const Loop = () => {
  const reduced = useReducedMotion();
  const [active, setActive] = useState(0);
  useEffect(() => {
    if (reduced) return;
    const id = setInterval(() => setActive((a) => (a + 1) % STEPS.length), 2200);
    return () => clearInterval(id);
  }, [reduced]);

  return (
    <section className="c-space mt-10 md:mt-0 py-16" id="how" aria-labelledby="how-title">
      <p className="console-label text-aqua">How I build</p>
      <h2 id="how-title" className="mt-2 text-heading text-balance">The human stays in the loop.</h2>
      <ol className="grid gap-4 mt-10 md:grid-cols-3">
        {STEPS.map((s, i) => {
          const on = reduced || i === active;
          return (
            <motion.li
              key={s.key}
              className={`rounded-xl border bg-navy p-5 transition-colors duration-300 ${on ? TONE[s.tone].on : "border-white/10 text-neutral-500"}`}
              animate={{ opacity: on ? 1 : 0.55 }}
              transition={{ duration: 0.3 }}
            >
              <div className="flex items-center gap-3 console-label">
                <span className={`inline-block w-2 h-2 rounded-full ${on ? TONE[s.tone].dot : "bg-neutral-600"}`} aria-hidden="true" />
                <span>0{i + 1}</span>
                <span>{s.label}</span>
              </div>
              <p className="mt-3 text-neutral-300 text-pretty">{s.text}</p>
            </motion.li>
          );
        })}
      </ol>
      <p className="max-w-2xl mt-8 text-neutral-400 text-pretty">
        This site works the same way. A message you send through the contact form waits for me to read it. Nothing is sent back to you automatically.
      </p>
    </section>
  );
};

export default Loop;
