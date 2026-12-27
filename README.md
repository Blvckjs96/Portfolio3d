<div align="center">

# 3D Portfolio Website

**AI-integrated fullstack freelancer.**  
*I build things that work in production, not just in demos.*

[![Live Demo](https://img.shields.io/badge/Live_Demo-jasonngdev.com-000000?style=for-the-badge&logo=cloudflare&logoColor=white)](https://jasonngdev.com)
&nbsp;
[![GitHub](https://img.shields.io/badge/Blvckjs96-181717?style=for-the-badge&logo=github&logoColor=white)](https://github.com/Blvckjs96)

![React](https://img.shields.io/badge/React_19-20232A?style=flat-square&logo=react&logoColor=61DAFB)
![Vite](https://img.shields.io/badge/Vite_7-646CFF?style=flat-square&logo=vite&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-000000?style=flat-square&logo=three.js&logoColor=white)
![TailwindCSS](https://img.shields.io/badge/Tailwind_v4-0F172A?style=flat-square&logo=tailwindcss&logoColor=38BDF8)
![Node.js](https://img.shields.io/badge/Node.js-339933?style=flat-square&logo=node.js&logoColor=white)
![Cloudflare Workers](https://img.shields.io/badge/Cloudflare_Workers-F38020?style=flat-square&logo=cloudflareworkers&logoColor=white)

</div>

---

## Introduction

Most portfolios tell you what a developer *can* do. This one shows it.

A personal portfolio with a 3D hero, an experience timeline and a contact form that emails the owner.

## Features

- **Interactive 3D Graphics**: Powered by Three.js and React Three Fiber for WebGL-rendered visuals
- **Smooth Animations**: Framer Motion for the entrance, menu and hover animations; the 3D scene follows the scroll
- **Responsive Design**: Fully responsive layout using Tailwind CSS v4
- **3D Globe**: A turning globe of light points, drawn with Three.js
- **Contact Form**: Validated, rate-limited and checked by Cloudflare Turnstile; sends the owner one email through Resend, with no auto-reply
- **Persistent Submissions**: Each valid message is saved to Cloudflare D1 before the email goes out
- **Ask the Character**: One question at a time, answered by a model on Cloudflare Workers AI from the facts on the site, behind Turnstile and a rate limit
- **Project Showcase**: Dynamic project gallery with detailed modal views
- **Experience Timeline**: Visual timeline of professional experiences

### Contact Flow

```mermaid
flowchart LR
    A(["Visitor writes a message"]) --> B["POST /api/contact"]
    B --> C["Rate limit, validation,\nTurnstile check"]
    C --> D[("Cloudflare D1\nleads")]
    D --> E[["Resend\nemail to the owner"]]
    E --> F(["I read it and\nreply by email"])

    style A fill:#0f172a,stroke:#33c2cc,color:#e2e8f0
    style C fill:#0f172a,stroke:#33c2cc,color:#e2e8f0
    style D fill:#0f172a,stroke:#f38020,color:#e2e8f0
    style E fill:#0f172a,stroke:#475569,color:#e2e8f0
    style F fill:#0f172a,stroke:#33c2cc,color:#e2e8f0
```

> Limited to 5 messages per IP address every 15 minutes. A hidden field catches simple bots.
>
> Every check and what is still open: [How the contact form is defended](docs/contact-form-security.md).

## Tech Stack

### Core Technologies

| Technology | Version | Role |
|-----------|---------|------|
| ![React](https://img.shields.io/badge/React-20232A?style=flat-square&logo=react&logoColor=61DAFB) | 19.2.6 | UI framework with concurrent rendering |
| ![Vite](https://img.shields.io/badge/Vite-646CFF?style=flat-square&logo=vite&logoColor=white) | 7.3.8 | Build tool, instant HMR |
| ![Three.js](https://img.shields.io/badge/Three.js-000000?style=flat-square&logo=three.js&logoColor=white) | 0.179.1 | WebGL 3D rendering |

### 3D & Animation

| Technology | Role |
|-----------|------|
| ![R3F](https://img.shields.io/badge/@react--three/fiber-20232A?style=flat-square&logo=react&logoColor=61DAFB) | React renderer for Three.js |
| ![Drei](https://img.shields.io/badge/@react--three/drei-20232A?style=flat-square&logo=react&logoColor=white) | Helpers and abstractions for R3F |
| ![Framer Motion](https://img.shields.io/badge/Framer_Motion-0055FF?style=flat-square&logo=framer&logoColor=white) | Entrance, menu and hover animations |

### Styling & UI

| Technology | Role |
|-----------|------|
| ![Tailwind](https://img.shields.io/badge/Tailwind_CSS_v4-0F172A?style=flat-square&logo=tailwindcss&logoColor=38BDF8) | CSS-first utility framework |

### Backend & Infrastructure

| Technology | Role |
|-----------|------|
| ![Cloudflare Workers](https://img.shields.io/badge/Cloudflare_Workers-F38020?style=flat-square&logo=cloudflareworkers&logoColor=white) | Serves the built site and the `/api/*` routes |
| ![Cloudflare D1](https://img.shields.io/badge/Cloudflare_D1-F38020?style=flat-square&logo=cloudflare&logoColor=white) | SQLite database for leads and rate limits |
| ![Turnstile](https://img.shields.io/badge/Turnstile-F38020?style=flat-square&logo=cloudflare&logoColor=white) | Bot check on the contact form |
| ![Resend](https://img.shields.io/badge/Resend-000000?style=flat-square&logo=resend&logoColor=white) | Emails new messages to the owner |

## Key Components

- **Hero Section**: 3D character in a glass hall, with a line that types out what I build
- **About Section**: Short bio beside a glass shield, a framed photo and a turning globe
- **Projects Section**: Portfolio projects that open into case studies
- **Experiences Section**: One glass box per entry, browsed by swiping or picking a year

---

<div align="center">

**Available for freelance work.**  
Reach out through the [contact form](https://jasonngdev.com/#contact). I read every message myself and reply by email.

</div>

## Cloudflare Worker

Production runs on Cloudflare at [jasonngdev.com](https://jasonngdev.com): one Worker (`worker/`) serves the built site and `/api/*`, with a D1 database for leads. `server.js` is the earlier Render server and no longer serves the site.

```bash
npm run worker:migrate          # create the local D1 tables (.wrangler/ is local state)
echo "ADMIN_SECRET=pick-something" > .dev.vars
npm run worker:dev              # build, then http://localhost:8787 (admin at /admin)
npm test
```

Secrets the Worker uses on Cloudflare (`wrangler secret put`): `ADMIN_SECRET`, `CONTACT_TO_EMAIL`, `CONTACT_FROM_EMAIL`, `RESEND_API_KEY`, `TURNSTILE_SECRET` (plus `VITE_TURNSTILE_SITE_KEY` in `.env` or the shell at build time: `vite build` stops without it). Without the email keys the Worker stores the lead and records `notify_status = mock`; without `TURNSTILE_SECRET` it refuses every message, so local runs need Cloudflare's Turnstile test keys in `.dev.vars`. `wrangler.jsonc` holds the D1 ids for production and staging.

The question box calls Workers AI through the `AI` binding in `wrangler.jsonc` and needs no key. `npm run worker:dev` sends its questions to the real model on the logged-in Cloudflare account, so they count against that account's daily allowance.
