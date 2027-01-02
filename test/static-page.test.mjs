import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { experiences, featuredProjects, mySocials, profile } from "../src/constants/index.js";
import { HEADLINE, personLd, staticPage } from "../tools/static-page.js";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

test("the page without JavaScript carries every sentence the site shows from its constants", () => {
  const html = staticPage();
  const all = [profile.intro, profile.stack, profile.availability, ...profile.offer, ...profile.steps,
    ...featuredProjects.flatMap((p) => [p.title, p.status, p.summary, ...p.points]),
    ...experiences.flatMap((e) => [e.title, e.job, e.date, ...e.contents])];
  for (const line of all) assert.ok(html.includes(esc(line)), line);
  for (const s of mySocials) assert.ok(html.includes(`href="${s.href}"`), s.href);
  assert.ok(html.includes("Texas A&amp;M") && !html.includes("A&M"), "text is escaped");
});

test("its headline is the hero's", () => {
  const hero = read("src/components/HeroText.jsx").replace(/<\/?span[^>]*>/g, "").replace(/\s+/g, " ");
  assert.ok(hero.includes(HEADLINE));
  assert.ok(staticPage().includes(`<h1>${HEADLINE}</h1>`));
});

test("the structured data names only what the site says", () => {
  const person = personLd().mainEntity;
  assert.deepEqual(person.sameAs, mySocials.map((s) => s.href));
  for (const skill of person.knowsAbout) assert.ok(profile.stack.includes(skill), skill);
  assert.ok(experiences.some((e) => e.job === person.alumniOf.name));
  assert.ok(profile.intro.includes(person.name) && profile.intro.includes("full-stack developer in Texas"));
});

test("index.html keeps the hooks the build fills and a title and description a search result shows whole", () => {
  const html = read("index.html");
  assert.ok(html.includes('<div id="root"></div>'), "the build writes the static page into this exact element");
  const title = html.match(/<title>(.*?)<\/title>/)[1], description = html.match(/name="description" content="(.*?)"/)[1];
  assert.ok(title.length <= 60, `title is ${title.length} characters`);
  assert.ok(description.length <= 155, `description is ${description.length} characters`);
  assert.ok(read("public/robots.txt").includes("Sitemap: https://jasonngdev.com/sitemap.xml"));
  assert.ok(read("public/sitemap.xml").includes("<loc>https://jasonngdev.com/</loc>"));
});
