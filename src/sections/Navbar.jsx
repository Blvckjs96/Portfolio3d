import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { FolderOpen, User, Hammer, Mail, History, Menu, X } from "lucide-react";
import LiquidGlass from "../components/LiquidGlass";
import AnimatedIcon from "../components/Icon";

const NAV_LINKS = [
  { label: "Projects", href: "#projects", section: "projects", Icon: FolderOpen },
  { label: "About", href: "#about", section: "about", Icon: User },
  { label: "Experience", href: "#experience", section: "experience", Icon: History },
  { label: "Work with me", href: "#work-with-me", section: "work-with-me", Icon: Hammer },
  { label: "Contact", href: "#contact", section: "contact", Icon: Mail },
];

const EASE = [0.16, 1, 0.3, 1];

const PILL = {
  large: { px: 24, py: 12, gap: 16 },
  small: { px: 16, py: 8, gap: 10 },
};

function NavLinks({ activeSection, compact, onLinkClick }) {
  return (
    <nav className="hidden md:flex items-center gap-0.5">
      {NAV_LINKS.map(({ label, href, section }) => {
        const isActive = activeSection === section;
        return (
          <a
            key={section}
            href={href}
            onClick={onLinkClick}
            className={[
              "rounded-full font-medium transition-all duration-300",
              compact ? "text-[13px] px-2.5 py-1" : "text-[14px] px-3.5 py-1.5",
              isActive
                ? "bg-white/10 text-white"
                : "text-neutral-400 hover:text-white hover:bg-white/5",
            ].join(" ")}
          >
            {label}
          </a>
        );
      })}
    </nav>
  );
}

/* Icon-only nav — large phones (390px–639px) */
function IconNav({ activeSection, onLinkClick }) {
  return (
    <nav className="hidden min-[390px]:flex md:hidden items-center gap-0.5">
      {NAV_LINKS.map(({ label, href, section, Icon }) => {
        const isActive = activeSection === section;
        return (
          <a
            key={section}
            href={href}
            onClick={onLinkClick}
            aria-label={label}
            title={label}
            className={[
              "rounded-full p-2 transition-all duration-300",
              isActive
                ? "bg-white/10 text-white"
                : "text-neutral-400 hover:text-white hover:bg-white/5",
            ].join(" ")}
          >
            <AnimatedIcon icon={Icon} size={16} strokeWidth={2} tone="plain" />
          </a>
        );
      })}
    </nav>
  );
}

function MobileMenu({ activeSection, onClose }) {
  return (
    <nav className="flex flex-col p-1.5">
      {NAV_LINKS.map(({ label, href, section }) => {
        const isActive = activeSection === section;
        return (
          <a
            key={section}
            href={href}
            onClick={onClose}
            className={[
              "px-4 py-2.5 rounded-xl text-sm transition-colors duration-200",
              isActive
                ? "bg-white/10 text-white"
                : "text-neutral-400 hover:text-white hover:bg-white/5",
            ].join(" ")}
          >
            {label}
          </a>
        );
      })}
    </nav>
  );
}

const Navbar = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [activeSection, setActiveSection] = useState("home");
  // navState: 'top' | 'large' | 'small'
  const [navState, setNavState] = useState("top");
  const lastScrollY = useRef(0);

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      const delta = y - lastScrollY.current;

      if (y <= 10) {
        setNavState("top");
      } else if (Math.abs(delta) > 4) {
        setNavState(delta > 0 ? "small" : "large");
      }

      lastScrollY.current = y;
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (navState === "top") setIsOpen(false);
  }, [navState]);

  useEffect(() => {
    const detect = () => {
      const trigger = window.innerHeight * 0.35;
      let active = "home";
      for (const { section } of NAV_LINKS) {
        const el = document.getElementById(section);
        if (!el) continue;
        const top = el.getBoundingClientRect().top;
        if (top <= trigger) active = section;
      }
      setActiveSection(active);
    };
    detect();
    window.addEventListener("scroll", detect, { passive: true });
    return () => window.removeEventListener("scroll", detect);
  }, []);

  const isTop = navState === "top";
  const pillKey = navState === "large" ? "large" : "small";
  const cfg = PILL[pillKey];

  return (
    <>
      {/* ── Full-width bar — at top ── */}
      <AnimatePresence>
        {isTop && (
          <LiquidGlass
            key="fullbar"
            className="fixed inset-x-0 top-0 z-50"
            radius={0}
            tilt={0}
            refract={false}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.35, ease: EASE }}
          >
            <div className="mx-auto max-w-7xl c-space">
              <div className="flex items-center justify-between py-3">
                <a href="#home" className="text-[15px] font-bold text-white">
                  JasonNgDev
                </a>
                <button
                  onClick={() => setIsOpen((v) => !v)}
                  className="flex min-[390px]:hidden text-neutral-400 hover:text-white transition-colors focus:outline-none"
                  aria-label={isOpen ? "Close menu" : "Open menu"}
                >
                  <AnimatedIcon icon={isOpen ? X : Menu} size={24} tone="plain" />
                </button>
                <NavLinks activeSection={activeSection} onLinkClick={() => setIsOpen(false)} />
                {/* Large phones in fullbar: icon-only */}
                <IconNav activeSection={activeSection} onLinkClick={() => setIsOpen(false)} />
              </div>
            </div>
            <AnimatePresence>
              {isOpen && (
                <motion.div
                  className="md:hidden"
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.25, ease: EASE }}
                >
                  <div className="pb-3 c-space">
                    <MobileMenu activeSection={activeSection} onClose={() => setIsOpen(false)} />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </LiquidGlass>
        )}
      </AnimatePresence>

      {/* ── Floating pill — large (scroll up) or small (scroll down) ── */}
      <AnimatePresence>
        {!isTop && (
          <motion.div
            key="pill"
            className="fixed inset-x-0 top-0 z-50 flex justify-center pointer-events-none"
            style={{ paddingTop: "max(12px, env(safe-area-inset-top))" }}
            initial={{ opacity: 0, y: -24, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -24, scale: 0.92 }}
            transition={{ duration: 0.4, ease: EASE }}
          >
            <div className="pointer-events-auto relative flex flex-col items-center">
              {/* Morphing pill */}
              <LiquidGlass
                className="min-w-[160px] md:min-w-0"
                contentClassName="flex items-center justify-between gap-3 md:justify-start md:gap-4"
                radius={999}
                bezel={cfg.py + 10}
                blur={3}
                tilt={5}
                morph
                initial={false}
                animate={{
                  paddingLeft: cfg.px,
                  paddingRight: cfg.px,
                  paddingTop: cfg.py,
                  paddingBottom: cfg.py,
                }}
                transition={{ duration: 0.45, ease: EASE }}
              >
                <a href="#home" className="font-bold text-[13px] text-white shrink-0">
                  JasonNgDev
                </a>
                <div className="hidden md:block h-3.5 w-px bg-white/10 shrink-0" />
                {/* Desktop: text labels */}
                <NavLinks
                  activeSection={activeSection}
                  compact={navState === "small"}
                  onLinkClick={() => setIsOpen(false)}
                />
                {/* Large phones (390–639px): icon-only */}
                <IconNav
                  activeSection={activeSection}
                  onLinkClick={() => setIsOpen(false)}
                />
                {/* Tiny phones (<390px): hamburger */}
                <button
                  onClick={() => setIsOpen((v) => !v)}
                  className="flex min-[390px]:hidden text-neutral-400 hover:text-white transition-colors focus:outline-none"
                  aria-label={isOpen ? "Close menu" : "Open menu"}
                >
                  <AnimatedIcon icon={isOpen ? X : Menu} size={20} tone="plain" />
                </button>
              </LiquidGlass>

              {/* Mobile dropdown */}
              <AnimatePresence>
                {isOpen && (
                  <LiquidGlass
                    className="md:hidden absolute top-full mt-2 min-w-[170px]"
                    radius={22}
                    bezel={16}
                    blur={6}
                    tilt={0}
                    initial={{ opacity: 0, y: -8, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -8, scale: 0.95 }}
                    transition={{ duration: 0.2, ease: EASE }}
                  >
                    <MobileMenu activeSection={activeSection} onClose={() => setIsOpen(false)} />
                  </LiquidGlass>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};

export default Navbar;
