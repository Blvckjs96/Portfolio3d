import { lazy, Suspense, useEffect, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { useMediaQuery } from "react-responsive";
import SafeBoundary from "./SafeBoundary";
import { hasWebGL } from "../lib/webgl";

const World = lazy(() => import("../scene/World"));

// One fixed canvas behind the whole page, same scene on every screen size.
// Static poster: only when WebGL is unavailable or the scene crashed. Never shown as a loading state.
const Poster = () => (
  <div className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: "url(/assets/hero-poster.jpg)" }} />
);

const SceneLayer = () => {
  const reduced = useReducedMotion();
  const isMobile = useMediaQuery({ maxWidth: 767 });
  const [webgl] = useState(hasWebGL);
  const [mount, setMount] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setMount(true), 250); // let text paint first
    return () => clearTimeout(id);
  }, []);
  return (
    <div className="fixed inset-0 z-0 pointer-events-none" aria-hidden="true">
      <div className="absolute inset-0 bg-[#0b0e0f]" />
      {!webgl && <Poster />}
      {/* keeps text readable over the scene */}
      <div className="absolute inset-0 z-[1] bg-gradient-to-b md:bg-gradient-to-r from-[#0b0e0f]/70 via-[#0b0e0f]/20 to-transparent" />
      {webgl && mount && (
        <SafeBoundary fallback={<Poster />}>
          <Suspense fallback={null}>
            <div className={`absolute inset-0 transition-opacity duration-700 ${ready ? "opacity-100" : "opacity-0"}`}>
              <World reduced={Boolean(reduced)} isMobile={isMobile} onReady={() => setReady(true)} />
            </div>
          </Suspense>
        </SafeBoundary>
      )}
    </div>
  );
};

export default SceneLayer;
