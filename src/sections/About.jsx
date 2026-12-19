import { BadgeCheck, Sparkles, Zap } from "lucide-react";
import photo from "../assets/about/jason.jpg";
import Icon from "../components/Icon";
import LiquidGlass from "../components/LiquidGlass";
import { useStage } from "../lib/stage";

const STEPS = [
  { label: "AI proposes", icon: Sparkles, text: "A draft, a plan or an answer. Nothing has happened yet." },
  { label: "I approve", icon: BadgeCheck, text: "I read it and decide. This is the only step that moves things forward." },
  { label: "System acts", icon: Zap, text: "Only after approval does the software send, change or run anything." },
];

const About = () => {
  const flat = useStage("flat");
  return (
    <section className="chapter" id="about" aria-labelledby="about-title">
      <div className="chapter-pin chapter-low">
        <LiquidGlass radius={32} tint={0.82} tilt={1.5} className="p-5 md:p-7 lg:max-w-[29rem] xl:max-w-[33rem]">
          <p className="text-aqua">About</p>
          <h2 id="about-title" className="mt-1 chapter-title">The human stays <span className="text-aqua">in the loop.</span></h2>
          {/* with 3D on, the photo hangs in the scene as a glass frame */}
          <img src={photo} alt="Jason Nguyen" className={flat ? "mt-5 w-40 rounded-2xl" : "sr-only"} />
          <p className="mt-4 text-neutral-200 text-pretty">
            Hi, I'm Jason Nguyen, a full-stack developer in Texas. I build web and desktop apps with AI inside them: retrieval over documents, voice, and streaming chat. I've been building since 2023.
          </p>
          <ol className="grid gap-3 mt-5">
            {STEPS.map((s) => (
              <li key={s.label} className="flex gap-3.5">
                <Icon icon={s.icon} size={22} className="mt-0.5" />
                <p className="text-sm text-neutral-300 text-pretty"><strong className="block text-base font-medium text-white">{s.label}</strong>{s.text}</p>
              </li>
            ))}
          </ol>
          <p className="mt-5 text-sm text-neutral-300 text-pretty">
            Python, TypeScript and JavaScript across React, Node.js and FastAPI, with PostgreSQL, MongoDB, ChromaDB and Redis behind them.
          </p>
        </LiquidGlass>
      </div>
    </section>
  );
};

export default About;
