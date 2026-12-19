import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { BadgeCheck, Sparkles, Zap } from "lucide-react";
import LiquidGlass from "../components/LiquidGlass";
import Icon from "../components/Icon";

const STEPS = [
  { key: "propose", label: "AI proposes", tone: "teal", icon: Sparkles, text: "A draft, a plan or an answer. Nothing has happened yet." },
  { key: "approve", label: "I approve", tone: "amber", icon: BadgeCheck, text: "I read it and decide. This is the only step that moves things forward." },
  { key: "act", label: "System acts", tone: "teal", icon: Zap, text: "Only after approval does the software send, change or run anything." },
];

const Loop = () => {
  const [active, setActive] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setActive((a) => (a + 1) % STEPS.length), 2200);
    return () => clearInterval(id);
  }, []);

  return (
    <section className="c-space mt-10 md:mt-0 py-16" id="how" aria-labelledby="how-title">
      <p className="console-label text-aqua">How I build</p>
      <h2 id="how-title" className="mt-2 text-heading text-balance">The human stays in the loop.</h2>
      <p className="max-w-2xl mt-4 text-neutral-300 text-pretty">
        A model is only as useful as the harness around it. I build that harness: it orchestrates the model, verifies what it produces and stops at an approval gate, so the model can be pushed hard and a person still decides.
      </p>
      <ol className="grid gap-4 mt-10 md:grid-cols-3">
        {STEPS.map((s, i) => {
          const on = i === active;
          return (
            <LiquidGlass
              key={s.key}
              as="li"
              tone={s.tone}
              radius={26}
              bezel={22}
              className="list-none lg-card"
              animate={{ opacity: on ? 1 : 0.6, scale: on ? 1.02 : 1 }}
              transition={{ duration: 0.4 }}
            >
              <div className="flex items-center gap-3 console-label">
                <Icon icon={s.icon} size={20} tone={s.tone} />
                <span className="text-neutral-400">0{i + 1}</span>
                <span className={on ? (s.tone === "amber" ? "text-amber" : "text-aqua") : "text-neutral-400"}>{s.label}</span>
              </div>
              <p className="mt-3 text-neutral-200 text-pretty">{s.text}</p>
            </LiquidGlass>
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
