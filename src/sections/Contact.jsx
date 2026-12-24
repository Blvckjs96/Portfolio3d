import { useState } from "react";
import { AnimatePresence } from "framer-motion";
import { ArrowUpRight, Briefcase, Building2, Hammer, Mail, MessageSquare, Send, User } from "lucide-react";
import LiquidGlass from "../components/LiquidGlass";
import Icon from "../components/Icon";
import Alert from "../components/Alert";
import Turnstile from "../components/Turnstile";
import { mySocials } from "../constants";
import { getStage, setStage, speech, useStage } from "../lib/stage";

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
const OFFER = [
  "Full-stack web apps for small businesses: React, Node.js and PostgreSQL, with JWT authentication and HTTPS.",
  "AI features inside your product: retrieval over your documents, voice, streaming chat.",
  "Databases and REST APIs built for performance and mobile screens.",
];
const STEPS = ["You send a brief.", "I read it myself and reply by email.", "We agree scope and price directly. There are no automated quotes."];

const Contact = ({ leadType, onLeadType }) => {
  const flat = useStage("flat");
  const [token, setToken] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [formData, setFormData] = useState({ name: "", email: "", company: "", message: "", hp_url: "" });
  const [isSending, setIsSending] = useState(false);
  const [showAlert, setShowAlert] = useState(false);
  const [alertType, setAlertType] = useState("success");
  const [alertMessage, setAlertMessage] = useState("");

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
      // a Turnstile token works once: remount the widget for a fresh one
      setToken("");
      setAttempt((n) => n + 1);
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
        <p className="mt-3 text-neutral-200 text-pretty">I take freelance full-stack projects and I'm open to full-time roles. Remote, from Texas.</p>
        <div className="contact-more">
          <h3 className="mt-5 font-semibold text-aqua">What I build</h3>
          <ul className="grid gap-2 mt-2 text-sm text-neutral-300">{OFFER.map((o) => <li key={o} className="text-pretty">{o}</li>)}</ul>
          <h3 className="mt-5 font-semibold text-aqua">How it works</h3>
          <ol className="grid gap-1.5 pl-4 mt-2 text-sm list-decimal text-neutral-300">{STEPS.map((o) => <li key={o} className="text-pretty">{o}</li>)}</ol>
        </div>
        <div className="flex gap-5 mt-5 text-sm">
          {mySocials.map((x) => <a key={x.name} href={x.href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 py-1 text-neutral-200 hover:text-white duration-200">{x.name}<Icon icon={ArrowUpRight} size={16} /></a>)}
        </div>
      </div>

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
