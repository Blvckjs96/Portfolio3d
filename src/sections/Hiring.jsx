const FACTS = [
  ["Now", "CTO at Engenium, since Dec 2025. Full-stack work on an AI-powered RAG system."],
  ["Before", "Software Development Intern at SuperINTRO, Nov 2024 to Jan 2025. Freelance full-stack since 2023."],
  ["Education", "Bachelor of Computer Science, Texas A&M University. Graduated."],
];
const SKILLS = [
  ["Languages", "Python, TypeScript, JavaScript, C++, SQL"],
  ["Web", "React, Next.js, Node.js, Express, FastAPI, Django"],
  ["Data", "PostgreSQL, MongoDB, MySQL, ChromaDB, Redis"],
  ["AI", "RAG systems, LLM APIs, PyTorch, Whisper"],
];

const Hiring = ({ onPick }) => (
  <section id="hiring" className="c-space section-spacing" aria-labelledby="hiring-title">
    <p className="console-label text-aqua">For recruiters and hiring managers</p>
    <h2 id="hiring-title" className="mt-2 text-heading">Hiring</h2>
    <p className="max-w-2xl mt-4 text-lg text-neutral-300 text-pretty">
      Full-stack developer with AI and RAG experience, based in Texas and open to remote work worldwide.
    </p>
    <dl className="grid gap-4 mt-8 md:grid-cols-3">
      {FACTS.map(([k, v]) => (
        <div key={k} className="p-5 border rounded-xl border-white/10 bg-navy">
          <dt className="console-label text-neutral-500">{k}</dt>
          <dd className="mt-2 text-neutral-300">{v}</dd>
        </div>
      ))}
    </dl>
    <dl className="mt-6 divide-y divide-white/10 max-w-3xl">
      {SKILLS.map(([k, v]) => (
        <div key={k} className="flex flex-col gap-1 py-3 sm:flex-row sm:gap-6">
          <dt className="console-label sm:w-28 text-neutral-500">{k}</dt>
          <dd className="text-neutral-300">{v}</dd>
        </div>
      ))}
    </dl>
    <a href="#contact" onClick={() => onPick("job")} className="inline-block px-5 py-3 mt-8 rounded-md bg-radial from-lavender to-royal hover-animation">
      Contact me about a role
    </a>
  </section>
);

export default Hiring;
