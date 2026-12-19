import { Bot, Brain, Layers, Workflow } from "lucide-react";
import { featuredProjects } from "../constants";
import LiquidGlass from "../components/LiquidGlass";
import Icon from "../components/Icon";

const ICONS = [Workflow, Brain, Layers, Bot];

const Projects = () => {
  const [flagship, ...others] = featuredProjects;
  return (
    <section id="projects" className="c-space section-spacing" aria-labelledby="projects-title">
      <h2 id="projects-title" className="text-heading">Projects</h2>

      <LiquidGlass as="article" className="mt-10 lg-card lg-solid" radius={32} bezel={26} tilt={2}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="flex items-center gap-3 text-3xl font-semibold"><Icon icon={ICONS[0]} size={28} />{flagship.title}</h3>
          <span className="console-label text-aqua">Flagship · {flagship.status}</span>
        </div>
        <p className="max-w-2xl mt-4 text-lg text-neutral-300 text-pretty">{flagship.summary}</p>
        <ul className="grid gap-3 mt-6 md:grid-cols-2">
          {flagship.points.map((p) => (
            <li key={p} className="flex gap-3 text-neutral-400">
              <span className="mt-2 w-1.5 h-1.5 rounded-full bg-aqua shrink-0" aria-hidden="true" />
              <span>{p}</span>
            </li>
          ))}
        </ul>
      </LiquidGlass>

      <div className="grid gap-4 mt-4 md:grid-cols-2">
        {others.map((p, n) => (
          <LiquidGlass as="article" key={p.id} className="lg-card lg-solid" radius={28} bezel={22}>
            <h3 className="flex items-center gap-3 text-2xl font-semibold"><Icon icon={ICONS[n + 1] || Bot} size={24} />{p.title}</h3>
            <p className="mt-1 console-label text-neutral-500">{p.status}</p>
            <p className="mt-3 text-neutral-300">{p.summary}</p>
            <ul className="mt-4 space-y-2 text-sm text-neutral-400">
              {p.points.map((t) => <li key={t}>{t}</li>)}
            </ul>
          </LiquidGlass>
        ))}
      </div>
    </section>
  );
};

export default Projects;
