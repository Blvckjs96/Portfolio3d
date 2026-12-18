import { featuredProjects } from "../constants";

const Projects = () => {
  const [flagship, ...others] = featuredProjects;
  return (
    <section id="projects" className="c-space section-spacing" aria-labelledby="projects-title">
      <h2 id="projects-title" className="text-heading">Projects</h2>

      <article className="p-6 mt-10 border rounded-2xl border-aqua/40 bg-navy/60 backdrop-blur-md md:p-10">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h3 className="text-3xl font-semibold">{flagship.title}</h3>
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
      </article>

      <div className="grid gap-4 mt-4 md:grid-cols-2">
        {others.map((p) => (
          <article key={p.id} className="p-6 border rounded-2xl border-white/10 bg-navy/60 backdrop-blur-md">
            <h3 className="text-2xl font-semibold">{p.title}</h3>
            <p className="mt-1 console-label text-neutral-500">{p.status}</p>
            <p className="mt-3 text-neutral-300">{p.summary}</p>
            <ul className="mt-4 space-y-2 text-sm text-neutral-400">
              {p.points.map((t) => <li key={t}>{t}</li>)}
            </ul>
          </article>
        ))}
      </div>
    </section>
  );
};

export default Projects;
