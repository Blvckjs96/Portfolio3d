import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Atom, Boxes, ScanFace, Utensils, Workflow, X } from "lucide-react";
import { featuredProjects } from "../constants";
import Icon from "../components/Icon";
import LiquidGlass from "../components/LiquidGlass";
import { caseRect, setStage, shortName, useStage } from "../lib/stage";

const ICONS = { argo: Workflow, "ai-therapist": ScanFace, musicbox: Atom, "feathers-n-fins": Utensils }, iconOf = (p) => ICONS[p.id] ?? Boxes; // a project added later has a plain icon until one is picked for it

// phones show the names four to a page
const PAGES = featuredProjects.reduce((all, p, i) => (i % 4 ? all.at(-1).push(p) : all.push([p]), all), []);

const Points = ({ p }) => (
  <ul className="grid gap-3 mt-5 text-neutral-200 md:grid-cols-2 md:gap-x-8">
    {p.points.map((t) => (
      <li key={t} className="flex gap-3 text-pretty">
        <span className="mt-2 w-1.5 h-1.5 rounded-full bg-aqua shrink-0" aria-hidden="true" />
        <span>{t}</span>
      </li>
    ))}
  </ul>
);

// The glass behind this text is the 3D screen itself: it flies here and fits this box, then flies home.
function CaseStudy({ open, flat }) {
  const ref = useRef(null), box = useRef(null);
  const [shown, setShown] = useState(open);
  const p = featuredProjects[open >= 0 ? open : shown];
  if (open >= 0 && shown !== open) setShown(open);
  const close = () => setStage({ project: -1 });
  useLayoutEffect(() => {
    const d = ref.current;
    if (open < 0) return;
    if (!d.open) d.showModal();
    const el = (caseRect.el = box.current), measure = () => { caseRect.current = { x: el.offsetLeft + el.offsetWidth / 2, y: el.offsetTop + el.offsetHeight / 2, w: el.offsetWidth, h: el.offsetHeight }; };
    measure(); el.style.opacity = caseRect.live ? 0 : 1; // with the 3D on, the words arrive on the glass
    window.addEventListener("resize", measure);
    document.documentElement.style.overflow = "hidden";
    return () => { window.removeEventListener("resize", measure); document.documentElement.style.overflow = ""; };
  }, [open]);
  useEffect(() => {
    if (open >= 0) return;
    const id = setTimeout(() => ref.current?.open && ref.current.close(), caseRect.live ? 560 : 0); // the glass is nearly home
    return () => clearTimeout(id);
  }, [open]);
  return (
    <dialog ref={ref} className="case" data-open={open >= 0} data-flat={flat} aria-labelledby="case-title" onCancel={(e) => { e.preventDefault(); close(); }} onClick={(e) => e.target === ref.current && close()}>
      {p && (
        <div ref={box} className="case-box">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="console-label text-aqua">{p.flagship ? "Flagship · " : ""}{p.status}</p>
              <h3 id="case-title" className="flex items-center gap-3 mt-2 text-3xl font-semibold md:text-4xl"><Icon icon={iconOf(p)} size={30} />{p.title}</h3>
            </div>
            <LiquidGlass as="button" type="button" radius={999} blur={10} tilt={8} className="cursor-pointer shrink-0" contentClassName="p-3" aria-label="Close case study" onClick={close}>
              <Icon icon={X} size={20} tone="plain" />
            </LiquidGlass>
          </div>
          <p className="max-w-2xl mt-4 text-lg text-white text-pretty">{p.summary}</p>
          <Points p={p} />
        </div>
      )}
    </dialog>
  );
}

const Projects = () => {
  const open = useStage("project"), flat = useStage("flat");
  const [page, setPage] = useState(0);
  return (
    <section id="projects" className="chapter" aria-labelledby="projects-title">
      <div className="chapter-pin">
        <div className="chapter-text lg:max-w-[15rem]">
          <h2 id="projects-title" className="chapter-title">Projects</h2>
          <p className="mt-3 text-neutral-300 text-pretty">{featuredProjects.length} systems. Pick one and I'll bring it forward.</p>
        </div>
        <div className="names" data-flat={flat}>
          <div className="name-pages" onScroll={(e) => setPage(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>
            {PAGES.map((list, n) => (
              <ul key={n} className="name-page">
                {list.map((p) => {
                  const i = featuredProjects.indexOf(p);
                  return (
                    <li key={p.id}>
                      <LiquidGlass as="button" type="button" radius={999} blur={12} className="pick" aria-haspopup="dialog" onClick={() => setStage({ project: i })}>
                        <Icon icon={iconOf(p)} size={18} /><span>{shortName(p.title)}</span>
                      </LiquidGlass>
                      {/* with 3D on these words are on the project's screen and in its case study: here they are for screen readers and search engines */}
                      <p className={flat ? "mt-2 text-sm text-neutral-300" : "sr-only"}>{p.summary}</p>
                      <ul className="sr-only">{p.points.map((t) => <li key={t}>{t}</li>)}</ul>
                    </li>
                  );
                })}
              </ul>
            ))}
          </div>
          {PAGES.length > 1 && !flat && <div className="name-dots" aria-hidden="true">{PAGES.map((_, n) => <span key={n} data-on={n === page} />)}</div>}
        </div>
      </div>
      <CaseStudy open={open} flat={flat} />
    </section>
  );
};

export default Projects;
