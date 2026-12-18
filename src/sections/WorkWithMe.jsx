import { Briefcase, Hammer, MessageSquare } from "lucide-react";
import LiquidGlass from "../components/LiquidGlass";
import Icon from "../components/Icon";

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

const WorkWithMe = () => (
  <section id="work-with-me" className="c-space section-spacing" aria-labelledby="wwm-title">
    <p className="console-label text-aqua">Clients and hiring managers</p>
    <h2 id="wwm-title" className="mt-2 text-heading">Work with me</h2>
    <p className="max-w-2xl mt-4 text-lg text-neutral-300 text-pretty">
      I take freelance full-stack projects and I'm open to full-time roles. Remote, from Texas.
    </p>
    <div className="grid gap-4 mt-8 md:grid-cols-2">
      <LiquidGlass className="lg-card" radius={28} bezel={22}>
        <h3 className="flex items-center gap-2 console-label text-neutral-300"><Icon icon={Hammer} size={18} />What I build</h3>
        <ul className="mt-4 space-y-3 text-neutral-200">
          {OFFER.map((o) => <li key={o} className="text-pretty">{o}</li>)}
        </ul>
      </LiquidGlass>
      <LiquidGlass className="lg-card" radius={28} bezel={22}>
        <h3 className="flex items-center gap-2 console-label text-neutral-300"><Icon icon={MessageSquare} size={18} />How it works</h3>
        <ol className="mt-4 space-y-3 list-decimal list-inside text-neutral-200">
          {STEPS.map((s) => <li key={s} className="text-pretty">{s}</li>)}
        </ol>
        <p className="flex items-start gap-2 mt-5 text-neutral-300 text-pretty">
          <Icon icon={Briefcase} size={18} className="mt-1" />
          Hiring for a role? Pick "A role / hiring" in the form below. It goes to the same inbox.
        </p>
      </LiquidGlass>
    </div>
  </section>
);

export default WorkWithMe;
