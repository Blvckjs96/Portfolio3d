const OFFER = [
  "Full-stack web apps for small businesses: React, Node.js and PostgreSQL, with JWT authentication and HTTPS.",
  "AI features inside your product: retrieval over your documents, voice, streaming chat.",
  "Databases and REST APIs built for performance and mobile screens.",
];
const STEPS = [
  "You send a brief.",
  "I read it myself and reply by email.",
  "We agree scope and price directly. There are no automated quotes.",
];

const WorkWithMe = ({ onPick }) => (
  <section id="work-with-me" className="c-space section-spacing" aria-labelledby="wwm-title">
    <p className="console-label text-aqua">For clients</p>
    <h2 id="wwm-title" className="mt-2 text-heading">Work with me</h2>
    <p className="max-w-2xl mt-4 text-lg text-neutral-300 text-pretty">
      I take freelance full-stack projects, remotely, from Texas.
    </p>
    <div className="grid gap-8 mt-8 md:grid-cols-2">
      <div>
        <h3 className="console-label text-neutral-500">What I build</h3>
        <ul className="mt-3 space-y-3 text-neutral-300">
          {OFFER.map((o) => <li key={o}>{o}</li>)}
        </ul>
      </div>
      <div>
        <h3 className="console-label text-neutral-500">How it works</h3>
        <ol className="mt-3 space-y-3 text-neutral-300 list-decimal list-inside">
          {STEPS.map((s) => <li key={s}>{s}</li>)}
        </ol>
      </div>
    </div>
    <a href="#contact" onClick={() => onPick("client")} className="inline-block px-5 py-3 mt-8 rounded-md bg-radial from-lavender to-royal hover-animation">
      Send a project brief
    </a>
  </section>
);

export default WorkWithMe;
