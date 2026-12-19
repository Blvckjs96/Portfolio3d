import { lazy, Suspense, useState } from "react";
import { MotionConfig } from "framer-motion";
import Navbar from "./sections/Navbar";
import Hero from "./sections/Hero";
import SceneLayer from "./components/SceneLayer";
import { GlassDefs } from "./components/Icon";

const Loop = lazy(() => import("./sections/Loop"));
const Projects = lazy(() => import("./sections/Projects"));
const About = lazy(() => import("./sections/About"));
const Experiences = lazy(() => import("./sections/Experiences"));
const WorkWithMe = lazy(() => import("./sections/WorkWithMe"));
const Contact = lazy(() => import("./sections/Contact"));
const Footer = lazy(() => import("./sections/Footer"));

const App = () => {
  const [leadType, setLeadType] = useState("other");
  return (
    <MotionConfig reducedMotion="never">
      <a href="#main" className="skip-link">Skip to content</a>
      <GlassDefs />
      <SceneLayer />
      <div className="container relative z-10 mx-auto max-w-7xl">
        <Navbar />
        <main id="main">
          <Hero />
          <Suspense fallback={null}>
            <Loop />
            <Projects />
            <About />
            <Experiences />
            <WorkWithMe />
            <Contact leadType={leadType} onLeadType={setLeadType} />
          </Suspense>
        </main>
        <Suspense fallback={null}>
          <Footer />
        </Suspense>
      </div>
    </MotionConfig>
  );
};

export default App;
