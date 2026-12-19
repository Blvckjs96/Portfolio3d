import { useEffect, useRef } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { experiences } from "../constants";
import Icon from "../components/Icon";
import LiquidGlass from "../components/LiquidGlass";
import { expCard, getStage, setStage, useStage } from "../lib/stage";

const Details = ({ item }) => (
  <ul className="grid gap-1.5 mt-2.5 leading-snug text-neutral-100 lg:gap-2.5 lg:mt-4">
    {item.contents.map((c) => <li key={c} className="text-pretty">{c}</li>)}
  </ul>
);
const go = (n) => setStage({ year: Math.min(experiences.length - 1, Math.max(0, n)) });

const Experience = () => {
  const year = useStage("year"), flat = useStage("flat"), item = experiences[year], from = useRef(null);
  // a sideways pull drags the boxes along the rail; let go and the nearest one comes forward
  useEffect(() => {
    if (flat) return;
    const move = (e) => { if (from.current !== null) expCard.drag = Math.max(-1.2, Math.min(1.2, (e.clientX - from.current) / 260)); };
    const up = () => { if (from.current === null) return; const d = expCard.drag; from.current = null; expCard.drag = 0; if (Math.abs(d) > 0.16) go(getStage().year - Math.sign(d)); };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
    return () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up); };
  }, [flat]);
  return (
    <section className="chapter exp" id="experience" aria-labelledby="exp-title"
      onPointerDown={(e) => { if (!flat && !e.target.closest("button,a")) from.current = e.clientX; }}
      onKeyDown={(e) => { if (e.key === "ArrowRight") go(year + 1); if (e.key === "ArrowLeft") go(year - 1); }}>
      <div className="chapter-pin">
        <div className="chapter-text lg:max-w-[14rem]">
          <h2 id="exp-title" className="chapter-title">My work experience</h2>
          <p className="mt-3 text-neutral-300 text-pretty">Swipe the boxes, or pick a year.</p>
        </div>
        <ul className="chapter-picks" data-flat={flat}>
          {experiences.map((e, i) => (
            <li key={e.date}>
              <LiquidGlass as="button" type="button" radius={999} blur={12} className="pick" data-on={!flat && year === i} aria-pressed={year === i} aria-controls="exp-detail" onClick={() => go(i)}>
                <span className="font-mono text-aqua">{e.year}</span><span>{e.job.replace(" (CTO)", "").replace(" University", "")}</span>
              </LiquidGlass>
              {flat && <div className="mt-2 mb-4"><p>{e.title}, {e.job}. {e.date}</p><Details item={e} /></div>}
            </li>
          ))}
        </ul>
      </div>
      {/* the words of the box beside him: the scene keeps this pinned to the glass */}
      {!flat && (
        <div id="exp-detail" ref={(el) => { expCard.el = el; }} className="exp-card" aria-live="polite">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-[1.25em] leading-tight font-semibold lg:text-[1.7em]">{item.title}</h3>
              <p className="mt-1 text-neutral-100">{item.job} <span className="font-mono text-[0.88em] text-aqua max-lg:block lg:ml-2">{item.date}</span></p>
            </div>
            <div className="flex gap-1 -mt-1 -mr-1 shrink-0">
              {[[ChevronLeft, -1, "Previous"], [ChevronRight, 1, "Next"]].map(([I, d, label]) => (
                <button key={label} type="button" className="p-2 rounded-full cursor-pointer text-neutral-100 hover:bg-white/10 disabled:opacity-30 disabled:cursor-default" aria-label={label} disabled={!experiences[year + d]} onClick={() => go(year + d)}><Icon icon={I} size={20} tone="plain" /></button>
              ))}
            </div>
          </div>
          <Details item={item} />
        </div>
      )}
    </section>
  );
};

export default Experience;
