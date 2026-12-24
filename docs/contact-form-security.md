# How the contact form is defended

The contact form on [jasonngdev.com](https://jasonngdev.com) is the only place the site takes input from strangers. A message is written to a database and triggers an email to me, so it is the part of the site most worth attacking. This page lists what the Worker checks, in the order it checks them, and what it does not cover yet.

Code: [`worker/index.js`](../worker/index.js). Tests: [`test/worker.test.mjs`](../test/worker.test.mjs), run with `npm test`.

## What I am defending against

- Bots filling the form with spam.
- Someone using the form to send email to other people.
- Floods that fill the database or use up the email quota.
- Someone reading the messages other visitors sent.
- A real message getting lost because the email provider is down.

## The checks, in order

| # | Check | Why |
|---|-------|-----|
| 1 | The request must be `application/json`, otherwise `415`. | An HTML form on another site can only post form or plain-text bodies. JSON from another origin needs a CORS preflight, and the Worker does not answer one. |
| 2 | Bodies over 16 KB get `413`. | The longest valid message is 3,000 characters. Anything much bigger is not a message. |
| 3 | A hidden field (`hp_url`) that people never see. If it is filled in, the Worker answers "success" and stores nothing. | A simple bot gets no signal that it was caught, so it has nothing to adapt to. |
| 4 | Rate limit: 5 requests per IP address every 15 minutes, counted in D1. | The IP comes from `cf-connecting-ip`, which Cloudflare sets and the client cannot change. Rejected and invalid requests count too. Only a SHA-256 hash of the IP is stored. |
| 5 | Validation: name and company are one line of at most 100 characters, the email is at most 254 characters and has no spaces, angle brackets, commas or semicolons, the lead type comes from a fixed list, and the message is at most 3,000 characters. | The name goes into the email subject. Refusing line breaks there stops header injection. |
| 6 | Cloudflare Turnstile: the token is verified on the server, together with the visitor's IP. | The browser widget alone proves nothing. Only the server-side check counts. |
| 7 | The message is saved to D1 first, with bound parameters. Only then is the email sent. | If the insert fails the visitor gets `503` and no email goes out. If the email fails the message is still saved and marked `failed`, so I can see it on the admin page. |
| 8 | The email goes to one address, taken from a Worker secret. The visitor's address is used only as `Reply-To`. | The server never sends mail to an address a visitor typed, so the form cannot be used to mail third parties. |

## The admin page

`/api/admin/*` lists the messages and lets me change their status. It needs a secret in the `Authorization` header.

- The Worker hashes both the supplied token and the real secret with SHA-256, then compares the two digests in constant time. Response time does not depend on how many characters matched or on the token's length.
- If no admin secret is configured the endpoint answers `503`. It never falls back to being open.
- The status must be one of four fixed values and the id must look like a UUID. Both are bound parameters.
- The page is marked `noindex`. The browser keeps the secret in `sessionStorage`, so it is gone when the tab closes.

## What the tests pin down

- A filled honeypot stores nothing.
- Bad input (not an email, too long, line breaks in the name or company, an unknown lead type) is rejected and stores nothing.
- The sixth request from one IP inside the window gets `429`, and another IP is not affected.
- A valid message is stored even when the email provider fails.
- With an email provider configured, exactly one email is sent, to me, and none to the visitor.
- The admin endpoints refuse a missing or wrong secret.

## What it does not do yet

- **No security headers.** The site sends no Content-Security-Policy, HSTS or frame protection yet. That matters most for the admin page: a script injected into the page could read the secret from `sessionStorage`. [Pull request #9](https://github.com/Blvckjs96/Portfolio3d/pull/9) adds the headers.
- **Turnstile is skipped when its secret is missing.** A misconfigured deploy would run without the bot check and nobody would notice. The same pull request makes the form refuse every message in that case.
- **The rate limit is not atomic.** It counts, then inserts. Several requests arriving at the same moment can all pass the count, so a burst can go a little over 5.
- **The IP hash has no salt.** There are only about four billion IPv4 addresses, so the hash can be reversed by trying them all. It keeps raw IPs out of the table, but it is not anonymisation.
- **Admin login attempts are not rate limited.** The defence is a long random secret.
- **The 16 KB limit is checked after the body is read**, so it limits what gets processed, not what gets received. Cloudflare's own request limits apply before that.
