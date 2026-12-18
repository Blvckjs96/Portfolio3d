import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import Alert from "../components/Alert";
import { Particles } from "../components/Particles";

const Contact = () => {
  const [formData, setFormData] = useState({ name: "", email: "", message: "", hp_url: "" });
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
          message: formData.message,
          hp_url: formData.hp_url,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `Server error: ${res.status}`);
      setFormData({ name: "", email: "", message: "", hp_url: "" });
      showAlertMessage("success", "Message received. I'll reply by email.");
    } catch (err) {
      showAlertMessage("danger", err.message || "Something went wrong. Please try again.");
    } finally {
      setIsSending(false);
    }
  };

  return (
    <section className="relative flex items-center c-space section-spacing" id="contact">
      <Particles
        className="absolute inset-0 -z-50"
        quantity={100}
        ease={80}
        color={"#ffffff"}
        refresh
      />

      {/* Alert lives outside the card so it's always fixed to the viewport */}
      <AnimatePresence>
        {showAlert && <Alert key="contact-alert" type={alertType} text={alertMessage} />}
      </AnimatePresence>

      <div className="flex flex-col items-center justify-center max-w-md p-5 mx-auto border border-white/10 rounded-2xl bg-primary">
        <div className="flex flex-col items-start w-full gap-5 mb-10">
          <h2 className="text-heading">Let's Talk</h2>
          <p className="font-normal text-neutral-400">
            Whether you're looking to build a new website, improve your existing
            platform, or bring a unique project to life, I'm here to help.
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

          <div className="mb-5">
            <label htmlFor="name" className="field-label">
              Full Name
            </label>
            <input
              id="name"
              name="name"
              type="text"
              maxLength={100}
              className="field-input field-input-focus disabled:opacity-50 disabled:cursor-not-allowed"
              placeholder="John Doe"
              autoComplete="name"
              value={formData.name}
              onChange={handleChange}
              required
              disabled={isSending}
            />
          </div>

          <div className="mb-5">
            <label htmlFor="email" className="field-label">
              Email
            </label>
            <input
              id="email"
              name="email"
              type="email"
              maxLength={254}
              className="field-input field-input-focus disabled:opacity-50 disabled:cursor-not-allowed"
              placeholder="john@example.com"
              autoComplete="email"
              value={formData.email}
              onChange={handleChange}
              required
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
              placeholder="Describe your project or idea..."
              value={formData.message}
              onChange={handleChange}
              required
              disabled={isSending}
            />
          </div>

          <p className="mb-3 text-xs text-neutral-500">
            An AI drafts a summary of your message for me to review. Nothing it writes is sent to you.
          </p>
          <button
            type="submit"
            disabled={isSending}
            className="w-full mt-2 px-1 py-3 text-lg text-center rounded-md cursor-pointer bg-radial from-lavender to-royal hover-animation disabled:opacity-50"
          >
            {isSending ? "Sending..." : "Send message"}
          </button>
        </form>

      </div>
    </section>
  );
};

export default Contact;
