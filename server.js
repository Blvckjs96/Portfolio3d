/* global process */
import express from "express";
import emailjs from "@emailjs/nodejs";
import { createClient } from "@supabase/supabase-js";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import { promises as fs } from "fs";
import { resolveMx } from "dns/promises";
import { randomUUID } from "crypto";
import rateLimit from "express-rate-limit";

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
);

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const LOG_FILE = join(__dirname, "data", "submissions.jsonl");

async function validateEmailDomain(email) {
  const domain = email.split("@")[1];
  if (!domain) return false;
  try {
    const records = await resolveMx(domain);
    return Array.isArray(records) && records.length > 0;
  } catch {
    return false;
  }
}

async function logSubmission(entry) {
  const { error } = await supabase.from("submissions").insert({
    id: entry.id,
    from_name: entry.from_name,
    from_email: entry.from_email,
    message: entry.message,
  });
  if (error) {
    console.error("Supabase insert error:", error.message);
    // Fallback: write to local JSONL so no submission is ever lost
    await fs.mkdir(join(__dirname, "data"), { recursive: true });
    await fs.appendFile(LOG_FILE, JSON.stringify(entry) + "\n", "utf8");
  }
}

const isLine = (v, max) => typeof v === "string" && v.trim().length > 0 && v.length <= max && !/[\r\n]/.test(v);

const app = express();
app.set("trust proxy", 1); // Render sits behind one proxy; without this every visitor shares one rate-limit bucket
app.use(express.json({ limit: "16kb" }));
app.use(express.static(join(__dirname, "dist")));

const contactLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 5, message: { error: "Too many requests, please try again later." } });

app.post("/api/contact", contactLimiter, async (req, res) => {
  // Only these fields are read: recipients and prices are never taken from the client.
  const { from_name, from_email, message, hp_url } = req.body ?? {};
  if (hp_url) return res.json({ success: true }); // honeypot: pretend it worked

  if (
    !isLine(from_name, 100) ||
    !isLine(from_email, 254) ||
    !/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(from_email) ||
    typeof message !== "string" || !message.trim() || message.length > 3000
  ) {
    return res.status(400).json({ error: "Please check your name, email and message (up to 3000 characters)." });
  }

  if (!process.env.CONTACT_TO_EMAIL) {
    console.error("Contact error: CONTACT_TO_EMAIL is not set.");
    return res.status(503).json({ error: "The contact form is unavailable right now." });
  }

  const domainValid = await validateEmailDomain(from_email);
  if (!domainValid) {
    return res.status(400).json({ error: "Email address appears to be invalid. Please use a real email." });
  }

  try {
    // One email, to the owner only. No auto-reply: it would send mail to whatever address a visitor types.
    await emailjs.send(
      process.env.EMAILJS_SERVICE_ID,
      process.env.EMAILJS_NOTIFICATION_TEMPLATE_ID,
      {
        to_email: process.env.CONTACT_TO_EMAIL,
        from_name,
        from_email,
        message,
      },
      { publicKey: process.env.EMAILJS_PUBLIC_KEY, privateKey: process.env.EMAILJS_PRIVATE_KEY },
    );

    await logSubmission({
      id: randomUUID(),
      timestamp: new Date().toISOString(),
      from_name,
      from_email,
      message,
    });

    res.json({ success: true });
  } catch (err) {
    console.error("Contact error:", err.message);
    res.status(500).json({ error: "Failed to send email." });
  }
});

app.get("*", (req, res) => {
  res.sendFile(join(__dirname, "dist", "index.html"));
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
