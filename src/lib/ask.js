// The page's side of one question to /api/chat, kept apart from React so test/ask.test.mjs can run it.
export const NO_CHECK = "I couldn't check your browser. Tick the box in the message form and ask again, or try another browser.";
export const DOWN = "I can't answer right now. Send me a message and I'll reply by email.";
const PASS_MS = 25 * 60 * 1000; // the server's pass lasts 30 minutes: stop counting on it a little early

// post(question, token) resolves to { ok, data }. token() waits for the form's Turnstile token and gives "" when none comes.
// renew() asks the widget for a new token. pass = { until } is remembered between questions.
export async function askHim(question, { post, token, renew, pass, now = Date.now }) {
  try {
    let t = now() < pass.until ? "" : await token();
    if (!t && now() >= pass.until) return { line: NO_CHECK };
    let { ok, data } = await post(question, t);
    if (data.check) { // the pass ran out, the visitor's address changed or the token went stale: one more try on a new token
      pass.until = 0;
      if (t) renew();
      if (!(t = await token())) return { line: NO_CHECK };
      ({ ok, data } = await post(question, t));
    }
    if (data.verified) { pass.until = now() + PASS_MS; renew(); } // the token is spent: the form gets a new one
    return ok && data.answer ? { line: data.answer, ok } : { line: data.error || DOWN };
  } catch {
    return { line: DOWN }; // offline, timed out, or an answer that is not JSON
  }
}
