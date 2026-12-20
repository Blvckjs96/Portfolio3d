import { lazy, Suspense, useEffect, useState } from "react";
import { useMediaQuery } from "react-responsive";
import SafeBoundary from "./SafeBoundary";
import { setStage, useStage } from "../lib/stage";

const World = lazy(() => import("../scene/World"));

// One fixed canvas behind the whole page, same scene on every screen size.
// Static poster: only when WebGL is unavailable or the scene crashed. Never shown as a loading state.
const Poster = () => {
  useEffect(() => { setStage({ flat: true }); document.documentElement.classList.add("flat"); }, []); // the page then shows what the glass would have shown
  return <div className="absolute inset-0 bg-no-repeat bg-[length:auto_62%] bg-[position:84%_bottom] lg:bg-cover lg:bg-center" style={{ backgroundImage: "url(/assets/hero-poster.jpg)" }} />;
};

const SceneLayer = () => {
  const isMobile = useMediaQuery({ maxWidth: 1023 });
  const webgl = !useStage("flat");
  const [mount, setMount] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setMount(true), 250); // let text paint first
    return () => clearTimeout(id);
  }, []);
  return (
    <div className="fixed inset-0 z-0 pointer-events-none" aria-hidden="true">
      <div className="absolute inset-0 bg-[#05090c]" />
      {!webgl && <Poster />}
      {/* keeps text readable over the scene */}
      <div className="absolute inset-0 z-[1] bg-gradient-to-b lg:bg-gradient-to-r from-[#05090c]/75 via-[#05090c]/10 via-35% to-transparent" />
      {webgl && mount && (
        <SafeBoundary fallback={<Poster />}>
          <Suspense fallback={null}>
            <div className={`absolute inset-0 transition-opacity duration-700 ${ready ? "opacity-100" : "opacity-0"}`}>
              <World isMobile={isMobile} onReady={() => setReady(true)} />
            </div>
          </Suspense>
        </SafeBoundary>
      )}
    </div>
  );
};

export default SceneLayer;
