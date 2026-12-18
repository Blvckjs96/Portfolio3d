import { useRef } from "react";
import Card from "../components/Card";
import { Frameworks } from "../components/Frameworks";
import LiquidGlass from "../components/LiquidGlass";
import Icon from "../components/Icon";
import { ArrowRight, User } from "lucide-react";

// Drop a real photo at src/assets/about/jason.(jpg|png|webp) and it replaces the illustration below.
const PHOTO = Object.values(import.meta.glob("../assets/about/jason.{jpg,jpeg,png,webp}", { eager: true, query: "?url", import: "default" }))[0];

const About = () => {
  const grid2Container = useRef();
  return (
    <section className="c-space section-spacing" id="about">
      <h2 className="text-heading">About</h2>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-6 md:auto-rows-[18rem] mt-12">
        {/* Grid 1 */}
        <LiquidGlass className="grid-1" radius={32} bezel={24} tilt={2} contentClassName="flex items-end size-full p-6">
          {!PHOTO && (
            <LiquidGlass className="absolute top-6 right-6 size-28 md:size-36" radius={999} bezel={26} blur={4} tilt={10} float contentClassName="flex items-center justify-center size-full">
              <Icon icon={User} size={56} strokeWidth={1.25} />
            </LiquidGlass>
          )}
          {PHOTO && <img src={PHOTO} alt="Jason Nguyen" className="absolute inset-y-0 right-0 object-cover object-[50%_25%] w-2/5 h-full opacity-95 [mask-image:linear-gradient(to_left,black_60%,transparent)]" />}
          <div className="z-10 md:max-w-[60%]">
            <p className="headtext">Hi, I'm Jason Nguyen</p>
            <p className="subtext">
              I'm a full-stack developer in Texas. I build web and desktop apps
              with AI inside them: retrieval over documents, voice, and
              streaming chat. My rule for those systems is simple: AI proposes,
              a person decides, then the software acts. I've been building
              since 2023.
            </p>
          </div>
          <div className="absolute inset-x-0 pointer-events-none -bottom-4 h-1/2 sm:h-1/3 bg-gradient-to-t from-black/50" />
        </LiquidGlass>
        {/* Grid 2 */}
        <LiquidGlass className="grid-2" radius={32} bezel={24} tilt={2} contentClassName="size-full p-6">
          <div
            ref={grid2Container}
            className="flex items-center justify-center w-full h-full"
          >
            <p className="flex items-end text-5xl text-gray-500">
              AI PROPOSES. I DECIDE.
            </p>
            <Card
              style={{ rotate: "75deg", top: "30%", left: "20%" }}
              text="GRASP"
              containerRef={grid2Container}
            />
            <Card
              style={{ rotate: "-30deg", top: "60%", left: "45%" }}
              text="SOLID"
              containerRef={grid2Container}
            />
            <Card
              style={{ rotate: "90deg", bottom: "30%", left: "70%" }}
              text="Design Patterns"
              containerRef={grid2Container}
            />
            <Card
              style={{ rotate: "-45deg", top: "55%", left: "0%" }}
              text="Design Principles"
              containerRef={grid2Container}
            />
            <Card
              style={{ rotate: "20deg", top: "10%", left: "38%" }}
              text="SRP"
              containerRef={grid2Container}
            />
            <Card
              style={{ rotate: "30deg", top: "70%", left: "70%" }}
              image="assets/logos/python-pink.png"
              containerRef={grid2Container}
            />
          </div>
        </LiquidGlass>
        {/* Grid 3 */}
        <LiquidGlass className="grid-3" radius={32} bezel={24} tilt={2} contentClassName="size-full p-6">
          <div className="z-10 w-[70%]">
            <p className="headtext">Time Zone</p>
            <p className="subtext">
              Based in Texas. Open to remote work worldwide.
            </p>
          </div>
        </LiquidGlass>
        {/* Grid 4 */}
        <LiquidGlass className="grid-4" radius={32} bezel={24} tilt={2} tone="teal" contentClassName="size-full p-6">
          <div className="flex flex-col items-center justify-center gap-4 size-full">
            <p className="text-center headtext">
              Want to talk about a role or a project?
            </p>
            <LiquidGlass as="a" href="#work-with-me" tone="amber" radius={999} bezel={14} blur={3} tilt={8} className="lg-btn">
              Work with me <Icon icon={ArrowRight} size={18} tone="plain" />
            </LiquidGlass>
          </div>
        </LiquidGlass>
        {/* Grid 5 */}
        <LiquidGlass className="grid-5" radius={32} bezel={24} tilt={2} contentClassName="size-full p-6">
          <div className="z-10 w-[50%]">
            <p className="headText">Tech Stack</p>
            <p className="subtext">
              Python, TypeScript and JavaScript across React, Node.js and
              FastAPI, with PostgreSQL, MongoDB, ChromaDB and Redis behind them.
            </p>
          </div>
          <div className="absolute inset-y-0 md:inset-y-9 w-full h-full start-[50%] md:scale-125">
            <Frameworks />
          </div>
        </LiquidGlass>
      </div>
    </section>
  );
};

export default About;
