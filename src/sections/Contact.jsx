import { useState } from "react";
import { AnimatePresence } from "framer-motion";
import { Briefcase, Building2, Hammer, Mail, MessageSquare, Send, User } from "lucide-react";
import LiquidGlass from "../components/LiquidGlass";
import Icon from "../components/Icon";
import Alert from "../components/Alert";
import Turnstile from "../components/Turnstile";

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

const Contact = ({ leadType, onLeadType }) => {
  const [token, setToken] = useState("");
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
      showAlertMessage("success", "Message received. I'll reply by email.");
    } catch (err) {
      showAlertMessage("danger", err.message || "Something went wrong. Please try again.");
    } finally {
      setIsSending(false);
    }
  };

  return (
    <section className="relative flex items-center c-space section-spacing" id="contact">
      {/* Alert lives outside the card so it's always fixed to the viewport */}
      <AnimatePresence>
        {showAlert && <Alert key="contact-alert" type={alertType} text={alertMessage} />}
      </AnimatePresence>

      <LiquidGlass className="w-full max-w-md mx-auto lg-card" radius={32} bezel={26} tilt={2}>
      <div className="flex flex-col items-center justify-center">
        <div className="flex flex-col items-start w-full gap-5 mb-10">
          <h2 className="text-heading">Contact</h2>
          <p className="font-normal text-neutral-400">{HINT[leadType]}</p>
          <p className="flex items-start gap-2 text-sm text-neutral-400">
            <span className="mt-1.5 w-2 h-2 rounded-full bg-amber shrink-0" aria-hidden="true" />
            I read every message myself. You'll get a confirmation on this page, not an automated email.
          </p>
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

          <fieldset className="mb-5">
            <legend className="field-label">I'm writing about</legend>
            <div className="flex flex-wrap gap-2 mt-2">
              {TYPES.map(([value, label, Ic]) => (
                <label key={value} className={`inline-flex items-center gap-2 px-3 py-1.5 text-sm border rounded-full cursor-pointer duration-200 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-aqua ${leadType === value ? "border-amber text-amber bg-amber/10" : "border-white/15 text-neutral-300 hover:text-white"}`}>
                  <input type="radio" name="lead_type" value={value} checked={leadType === value} onChange={() => onLeadType(value)} className="sr-only" disabled={isSending} />
                  <Icon icon={Ic} size={16} tone={leadType === value ? "amber" : "teal"} />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="mb-5">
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

          <div className="mb-5">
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

          <div className="mb-5">
            <label htmlFor="company" className="inline-flex items-center gap-2 field-label">
              <Icon icon={Building2} size={16} />Company <span className="text-neutral-500">(optional)</span>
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

          <div className="mb-5">
            <label htmlFor="message" className="field-label">
              Message
            </label>
            <textarea
              id="message"
              name="message"
              rows="4"
              maxLength={3000}
              className="field-input field-input-focus disabled:opacity-50 disabled:cursor-not-allowed"
              placeholder="A few lines is enough."
              value={formData.message}
              onChange={handleChange}
              required
              disabled={isSending}
            />
          </div>

          <Turnstile onToken={setToken} />

          <LiquidGlass as="button" type="submit" disabled={isSending} radius={999} bezel={16} blur={3} tilt={4} className="w-full mt-2 lg-btn" contentClassName="justify-center w-full">
            <Icon icon={Send} size={18} tone="plain" />
            {isSending ? "Sending..." : "Send message"}
          </LiquidGlass>
        </form>

      </div>
      </LiquidGlass>
    </section>
  );
};

export default Contact;
