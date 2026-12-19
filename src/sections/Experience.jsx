import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { experiences } from "../constants";
import Icon from "../components/Icon";
import LiquidGlass from "../components/LiquidGlass";
import { setStage, useStage } from "../lib/stage";

const Details = ({ item }) => (
  <ul className="grid gap-1.5 mt-2.5 text-[0.84rem] leading-snug md:gap-2.5 md:leading-normal text-neutral-200 md:text-base">
    {item.contents.map((c) => <li key={c} className="text-pretty">{c}</li>)}
  </ul>
);

const Experience = () => {
  const year = useStage("year"), flat = useStage("flat"), item = experiences[year];
  return (
    <section className="chapter" id="experience" aria-labelledby="exp-title">
      <div className="chapter-pin">
        <div className="chapter-text lg:max-w-[14rem]">
          <h2 id="exp-title" className="chapter-title">My work experience</h2>
          <p className="mt-3 text-neutral-300 text-pretty">Pick a year and the light runs to it.</p>
        </div>
        <ul className="chapter-picks" data-flat={flat}>
          {experiences.map((e, i) => (
            <li key={e.date}>
              <LiquidGlass as="button" type="button" radius={999} blur={12} className="pick" data-on={year === i} aria-expanded={year === i} aria-controls="exp-detail" onClick={() => setStage({ year: year === i ? -1 : i })}>
                <span className="font-mono text-aqua">{e.year}</span><span>{e.job.replace(" (CTO)", "").replace(" University", "")}</span>
              </LiquidGlass>
              {flat && <div className="mt-2 mb-4"><p>{e.title}, {e.job}. {e.date}</p><Details item={e} /></div>}
            </li>
          ))}
        </ul>
        <div id="exp-detail" className="exp-detail" aria-live="polite">
          <AnimatePresence mode="wait">
            {item && !flat && (
              <motion.div key={year} initial={{ opacity: 0, y: 36, clipPath: "inset(0 0 100% 0 round 28px)" }} animate={{ opacity: 1, y: 0, clipPath: "inset(0 0 0% 0 round 28px)" }} exit={{ opacity: 0, y: 18 }} transition={{ duration: 0.5, delay: 0.25, ease: [0.16, 1, 0.3, 1] }}>
                <LiquidGlass radius={28} tilt={1.5} className="p-4 md:p-6">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <h3 className="text-lg leading-tight font-semibold md:text-2xl">{item.title}</h3>
                      <p className="mt-0.5 text-neutral-200">{item.job} <span className="font-mono text-sm text-amber max-md:block md:ml-2">{item.date}</span></p>
                    </div>
                    <button type="button" className="p-2 -m-1 rounded-full cursor-pointer text-neutral-300 hover:text-white" aria-label="Close details" onClick={() => setStage({ year: -1 })}><Icon icon={X} size={20} tone="plain" /></button>
                  </div>
                  <Details item={item} />
                </LiquidGlass>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
};

export default Experience;
