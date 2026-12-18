import HeroText from "../components/HeroText";

// The 3D scene is one fixed canvas (SceneLayer); this section is only the text over it.
const Hero = () => (
  <section className="flex items-start justify-center min-h-[100dvh] md:justify-start c-space" id="home">
    <HeroText />
  </section>
);

export default Hero;
