import { useEffect, useRef, useState } from "react";
import { AnimatePresence } from "framer-motion";
import { Briefcase, Building2, Hammer, Mail, MessageSquare, Send, User } from "lucide-react";
import LiquidGlass from "../components/LiquidGlass";
import Icon from "../components/Icon";
import Alert from "../components/Alert";
import Turnstile from "../components/Turnstile";
import { mySocials, profile } from "../constants";
import { getStage, setStage, speech, useStage } from "../lib/stage";
import { askHim } from "../lib/ask";

const TYPES = [
  ["job", "A role / hiring", Briefcase],
  ["client", "A client project", Hammer],
  ["other", "Something else", MessageSquare],
];
const HINT = {
  job: "Tell me about the role and the team.",
  client: "Describe what you want built and by when.",
  other: "What would you like to talk about?",
};

const signalApproved = () => setStage({ sent: (getStage().sent || 0) + 1 }); // the scene lets the signal through the checkpoint
// The marks are the ones in public/assets/socials: LinkedIn on its own blue with a white "in", GitHub's mark in white.
const BRANDS = {
  linkedin: { label: "LinkedIn", fill: "#0a66c2", back: true, d: "M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037c-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85c3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.06 2.06 0 0 1-2.063-2.065a2.064 2.064 0 1 1 2.063 2.065m1.782 13.019H3.555V9h3.564zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0z" },
  github: { label: "GitHub", fill: "#fff", d: "M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12z" },
};

const Contact = ({ leadType, onLeadType }) => {
  const flat = useStage("flat");
  const [token, setToken] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [formData, setFormData] = useState({ name: "", email: "", company: "", message: "", hp_url: "" });
  const [isSending, setIsSending] = useState(false);
  const [showAlert, setShowAlert] = useState(false);
  const [alertType, setAlertType] = useState("success");
  const [alertMessage, setAlertMessage] = useState("");
  const [question, setQuestion] = useState("");
  const [reply, setReply] = useState("");
  const [asking, setAsking] = useState(false);

  // he says the line over his head (the scene reads speech.line) and it stays under the box for anyone who missed it
  const say = (line, shown = line) => { setReply(shown); Object.assign(speech, { line, at: performance.now() }); };
  // a Turnstile token works once, for the form or for a question: remount the widget for a fresh one
  const latest = useRef(""), pass = useRef({ until: 0 });
  useEffect(() => { latest.current = token; }, [token]);
  const renew = () => { latest.current = ""; setToken(""); setAttempt((n) => n + 1); };
  // the check can still be running when the question is sent, or just spent: give it 10 s, less when the widget says it failed (null)
  const waitToken = async () => { for (let i = 0; i < 50 && latest.current === ""; i++) await new Promise((r) => setTimeout(r, 200)); return latest.current || ""; };
  const post = async (q, t) => {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question: q, turnstile_token: t }),
      signal: AbortSignal.timeout?.(20000), // a model that hangs must not leave the box waiting for good
    });
    return { ok: res.ok, data: await res.json() };
  };
  const ask = async (e) => {
    e.preventDefault();
    const q = question.trim();
    if (!q || asking) return;
    setAsking(true);
    say("Let me think.", "");
    const { line, ok } = await askHim(q, { post, token: waitToken, renew, pass: pass.current });
    say(line);
    if (ok) setQuestion("");
    setAsking(false);
  };

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const showAlertMessage = (type, message) => {
    setAlertType(type);
    setAlertMessage(message);
    setShowAlert(true);
    setTimeout(() => setShowAlert(false), 5000);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSending(true);
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          from_name: formData.name,
          from_email: formData.email,
          company: formData.company,
          lead_type: leadType,
          message: formData.message,
          hp_url: formData.hp_url,
          turnstile_token: token,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `Server error: ${res.status}`);
      setFormData({ name: "", email: "", company: "", message: "", hp_url: "" });
      signalApproved();
      showAlertMessage("success", "Message received. I'll reply by email.");
    } catch (err) {
      showAlertMessage("danger", err.message || "Something went wrong. Please try again.");
    } finally {
      setIsSending(false);
      renew();
    }
  };

  return (
    <section className="chapter chapter-last" id="contact" aria-labelledby="contact-title">
      {/* Alert lives outside the card so it's always fixed to the viewport */}
      <AnimatePresence>
        {showAlert && <Alert key="contact-alert" type={alertType} text={alertMessage} />}
      </AnimatePresence>

      {/* what he says with the handshake: the scene writes it and keeps it over his head */}
      {!flat && <p ref={(el) => { speech.el = el; }} className="speech" aria-hidden="true" />}

      <div className="chapter-text lg:max-w-[18rem] xl:max-w-[20rem]">
        <h2 id="contact-title" className="chapter-title">Work with me</h2>
        <p className="mt-3 text-neutral-200 text-pretty">{profile.availability}</p>
        <div className="contact-more">
          <h3 className="mt-5 font-semibold text-aqua">What I build</h3>
          <ul className="grid gap-2 mt-2 text-sm text-neutral-300">{profile.offer.map((o) => <li key={o} className="text-pretty">{o}</li>)}</ul>
          <h3 className="mt-5 font-semibold text-aqua">How it works</h3>
          <ol className="grid gap-1.5 pl-4 mt-2 text-sm list-decimal text-neutral-300">{profile.steps.map((o) => <li key={o} className="text-pretty">{o}</li>)}</ol>
        </div>
        <div className="flex flex-wrap gap-3 mt-5">
          {mySocials.map((x) => {
            const b = BRANDS[x.name.toLowerCase()];
            return (
              <LiquidGlass key={x.name} as="a" href={x.href} target="_blank" rel="noopener noreferrer" radius={999} blur={10} tint={0.45} tilt={6} className="lg-btn social">
                {/* ry alone, so both corner radii are half the height. A large rx is cut to half the width and half the height apart: an ellipse */}
                <svg className="run-ring" aria-hidden="true"><rect width="100%" height="100%" ry="50%" pathLength="100" /></svg>
                {b && (
                  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" className="flex-none">
                    {b.back && <rect x="2" y="2" width="20" height="20" fill="#fff" />}
                    <path fill={b.fill} d={b.d} />
                  </svg>
                )}
                {b?.label || x.name}
              </LiquidGlass>
            );
          })}
        </div>
      </div>

      {/* a question for him: under his feet on a wide screen, above the form on a phone. With 3D on a wide screen the bubble carries the answer, so the line here is for screen readers only */}
      <LiquidGlass className="p-3.5 ask" radius={24} tint={0.68} tilt={1.5}>
        <form onSubmit={ask}>
          <label htmlFor="ask" className="field-label">Ask me something</label>
          <div className="flex items-center gap-2">
            <input id="ask" type="text" maxLength={200} autoComplete="off" enterKeyHint="send" className="field-input field-input-focus read-only:opacity-50" placeholder="Where did you study?" value={question} onChange={(e) => setQuestion(e.target.value)} readOnly={asking} aria-busy={asking} />
            <LiquidGlass as="button" type="submit" aria-label="Ask" disabled={asking || !question.trim()} radius={999} blur={10} tint={0.45} tilt={4} className="flex-none mt-2 lg-btn ask-go">
              <Icon icon={Send} size={16} tone="plain" />
            </LiquidGlass>
          </div>
          <p className={`mt-2 text-sm text-white text-pretty empty:mt-0 ${flat ? "" : "lg:sr-only"}`} aria-live="polite">{reply}</p>
          <p className="mt-2 text-xs text-neutral-300 text-pretty">An AI answers from the facts on this site and can get them wrong. For anything that matters, send a message.</p>
        </form>
      </LiquidGlass>

      <LiquidGlass className="p-5 contact-form md:p-7" radius={32} tint={0.68} tilt={1.5}>
        <div className="mb-4">
          <h3 className="text-2xl font-semibold">Send a message</h3>
          <p className="mt-1 text-sm text-neutral-200">{HINT[leadType]}</p>
        </div>

        <form className="w-full" onSubmit={handleSubmit}>
          {/* Honeypot: hidden from people, filled by bots */}
          <input
            type="text"
            name="hp_url"
            value={formData.hp_url}
            onChange={handleChange}
            className="hidden"
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
          />

          <fieldset className="mb-3.5">
            <legend className="field-label">I'm writing about</legend>
            <div className="flex flex-wrap gap-2 mt-2">
              {TYPES.map(([value, label, Ic]) => (
                <label key={value} className={`inline-flex items-center gap-2 px-3 py-1.5 text-sm border rounded-full cursor-pointer duration-200 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-aqua ${leadType === value ? "border-aqua text-white bg-aqua/15" : "border-white/15 text-neutral-300 hover:text-white"}`}>
                  <input type="radio" name="lead_type" value={value} checked={leadType === value} onChange={() => onLeadType(value)} className="sr-only" disabled={isSending} />
                  <Icon icon={Ic} size={16} />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="grid sm:grid-cols-2 sm:gap-x-3">
          <div className="mb-3.5">
            <label htmlFor="name" className="inline-flex items-center gap-2 field-label">
              <Icon icon={User} size={16} />Full Name
            </label>
            <input
              id="name"
              name="name"
              type="text"
              maxLength={100}
              className="field-input field-input-focus disabled:opacity-50 disabled:cursor-not-allowed"
              placeholder="Your name"
              autoComplete="name"
              value={formData.name}
              onChange={handleChange}
              required
              disabled={isSending}
            />
          </div>

          <div className="mb-3.5">
            <label htmlFor="email" className="inline-flex items-center gap-2 field-label">
              <Icon icon={Mail} size={16} />Email
            </label>
            <input
              id="email"
              name="email"
              type="email"
              maxLength={254}
              className="field-input field-input-focus disabled:opacity-50 disabled:cursor-not-allowed"
              placeholder="you@company.com"
              autoComplete="email"
              value={formData.email}
              onChange={handleChange}
              required
              disabled={isSending}
            />
          </div>
          </div>

          <div className="mb-3.5">
            <label htmlFor="company" className="inline-flex items-center gap-2 field-label">
              <Icon icon={Building2} size={16} />Company <span className="text-neutral-300">(optional)</span>
            </label>
            <input
              id="company"
              name="company"
              type="text"
              maxLength={100}
              className="field-input field-input-focus disabled:opacity-50 disabled:cursor-not-allowed"
              autoComplete="organization"
              value={formData.company}
              onChange={handleChange}
              disabled={isSending}
            />
          </div>

          <div className="mb-3.5">
            <label htmlFor="message" className="field-label">
              Message
            </label>
            <textarea
              id="message"
              name="message"
              rows="3"
              maxLength={3000}
              className="field-input field-input-focus disabled:opacity-50 disabled:cursor-not-allowed"
              placeholder="A few lines is enough."
              value={formData.message}
              onChange={handleChange}
              required
              disabled={isSending}
            />
          </div>

          <Turnstile key={attempt} onToken={setToken} />

          <LiquidGlass as="button" type="submit" disabled={isSending || !token} radius={999} blur={10} tint={0.45} tilt={4} className="w-full mt-2 lg-btn" contentClassName="justify-center w-full">
            <Icon icon={Send} size={18} tone="plain" />
            {isSending ? "Sending..." : "Send message"}
          </LiquidGlass>
          <p className="mt-3 text-xs text-neutral-300 text-pretty">I read every message myself. You'll get a confirmation on this page, not an automated email.</p>
        </form>
      </LiquidGlass>
    </section>
  );
};

export default Contact;
