import { useEffect, useRef } from "react";

const SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY;

// Renders the Cloudflare Turnstile widget only when a site key is configured (waiting on Jason to create one).
const Turnstile = ({ onToken }) => {
  const box = useRef(null);
  useEffect(() => {
    if (!SITE_KEY) return;
    let widget;
    const mount = () => {
      widget = window.turnstile.render(box.current, { sitekey: SITE_KEY, callback: onToken, "expired-callback": () => onToken("") });
    };
    if (window.turnstile) mount();
    else {
      const s = document.createElement("script");
      s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      s.async = true;
      s.onload = mount;
      document.head.appendChild(s);
    }
    return () => { if (widget !== undefined && window.turnstile) window.turnstile.remove(widget); };
  }, [onToken]);
  return SITE_KEY ? <div ref={box} className="mb-5" /> : null;
};

export default Turnstile;
