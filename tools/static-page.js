// The page's words as plain HTML, and who the page is about as structured data, from the same constants the app shows.
// The build writes both into index.html (vite.config.js). A reader that runs no JavaScript (most crawlers other than Google's,
// a browser with scripts off) gets the content from there; React replaces the words when it starts.
import { experiences, featuredProjects, mySocials, profile } from "../src/constants/index.js";

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const list = (tag, items) => `<${tag}>${items.map((t) => `<li>${esc(t)}</li>`).join("")}</${tag}>`;

// The hero's headline (HeroText.jsx). A test keeps the two the same.
export const HEADLINE = "Full-stack developer building AI that asks before it acts.";

export const staticPage = () => [
  "<main data-static>",
  `<h1>${esc(HEADLINE)}</h1><p>${esc(profile.intro)}</p><p>${esc(profile.stack)}</p>`,
  "<h2>Projects</h2>",
  ...featuredProjects.map((p) => `<h3>${esc(p.title)}</h3><p>${esc(p.status)}</p><p>${esc(p.summary)}</p>${list("ul", p.points)}`),
  "<h2>Education and work</h2>",
  ...experiences.map((e) => `<h3>${esc(e.title)}, ${esc(e.job)}</h3><p>${esc(e.date)}</p>${list("ul", e.contents)}`),
  `<h2>Work with me</h2><p>${esc(profile.availability)}</p>${list("ul", profile.offer)}${list("ol", profile.steps)}`,
  `<p>${mySocials.map((s) => `<a href="${esc(s.href)}">${esc(s.name)}</a>`).join(" · ")}</p>`,
  "</main>",
].join("");

// schema.org: ties the name to this site and to the profiles, so a search engine can tell which Jason Nguyen this is.
// A test checks every value against the constants: nothing here may say more than the page does.
export const personLd = () => ({
  "@context": "https://schema.org",
  "@type": "ProfilePage",
  mainEntity: {
    "@type": "Person",
    name: "Jason Nguyen",
    url: "https://jasonngdev.com/",
    jobTitle: "Full-stack developer",
    address: { "@type": "PostalAddress", addressRegion: "TX", addressCountry: "US" },
    alumniOf: { "@type": "CollegeOrUniversity", name: "Texas A&M University" },
    knowsAbout: ["Python", "TypeScript", "JavaScript", "React", "Node.js", "FastAPI", "PostgreSQL", "MongoDB", "ChromaDB", "Redis"],
    sameAs: mySocials.map((s) => s.href),
  },
});
