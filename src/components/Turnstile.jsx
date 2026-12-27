import { useEffect, useRef, useState } from "react";

const SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY;

// Renders the Cloudflare Turnstile widget only when a site key is configured.
const Turnstile = ({ onToken }) => {
  const box = useRef(null);
  const [failed, setFailed] = useState("");
  useEffect(() => {
    if (!SITE_KEY) return;
    let widget;
    const mount = () => {
      widget = window.turnstile.render(box.current, {
        sitekey: SITE_KEY,
        theme: "dark",
        callback: (t) => { setFailed(""); onToken(t); },
        "expired-callback": () => onToken(""),
        // Send stays off without a token, so a failed check has to say why
        "error-callback": (code) => { setFailed(`code ${code}`); onToken(null); return true; }, // null: the check failed, "" would mean it is still running
      });
    };
    if (window.turnstile) mount();
    else {
      const s = document.createElement("script");
      s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      s.async = true;
      s.onload = mount;
      s.onerror = () => { setFailed("the check was blocked"); onToken(null); };
      document.head.appendChild(s);
    }
    return () => { if (widget !== undefined && window.turnstile) window.turnstile.remove(widget); };
  }, [onToken]);
  if (!SITE_KEY) return null;
  return (
    <div className="mb-5">
      <div ref={box} />
      {failed && <p role="alert" className="mt-2 text-xs text-red-300 text-pretty">Verification didn't finish ({failed}). Reload the page or try another browser.</p>}
    </div>
  );
};

export default Turnstile;
