import { Canvas, useFrame } from "@react-three/fiber";
import HeroText from "../components/HeroText";
import ParallaxBackground from "../components/parallaxBackground";
import { Astronaut } from "../components/Astronaut";
import { Float } from "@react-three/drei";
import { useMediaQuery } from "react-responsive";
import { useReducedMotion } from "framer-motion";
import { easing } from "maath";
import { Suspense, useState } from "react";
import Loader from "../components/Loader";
import SafeBoundary from "../components/SafeBoundary";
import { hasWebGL } from "../lib/webgl";

const Hero = () => {
  const isMobile = useMediaQuery({ maxWidth: 853 });
  const reduced = useReducedMotion();
  const [webgl] = useState(hasWebGL);
  const scene = (
    <Astronaut scale={isMobile && 0.23} position={isMobile && [0, -1.5, 0]} />
  );
  return (
    <section className="flex items-start justify-center min-h-[100dvh] overflow-hidden md:items-start md:justify-start c-space" id="home">
      <HeroText />
      <ParallaxBackground />
      {/* Without WebGL the page keeps the parallax backdrop and the text; the 3D figure is decoration only. */}
      {webgl && (
        <SafeBoundary>
          <figure className="absolute inset-0" style={{ width: "100vw", height: "100vh" }} aria-hidden="true">
            <Canvas camera={{ position: [0, 1, 3] }} frameloop={reduced ? "demand" : "always"}>
              <Suspense fallback={<Loader />}>
                {reduced ? scene : <Float>{scene}</Float>}
                {!reduced && <Rig />}
              </Suspense>
            </Canvas>
          </figure>
        </SafeBoundary>
      )}
    </section>
  );
};

function Rig() {
  return useFrame((state, delta) => {
    easing.damp3(
      state.camera.position,
      [state.mouse.x / 10, 1 + state.mouse.y / 10, 3],
      0.5,
      delta
    );
  });
}

export default Hero;
