<div align="center">

# 3D Portfolio Website

**AI-integrated fullstack freelancer.**  
*I build things that work in production, not just in demos.*

[![Live Demo](https://img.shields.io/badge/Live_Demo-portfolio3d--xem2.onrender.com-000000?style=for-the-badge&logo=render&logoColor=white)](https://portfolio3d-xem2.onrender.com/)
&nbsp;
[![GitHub](https://img.shields.io/badge/Blvckjs96-181717?style=for-the-badge&logo=github&logoColor=white)](https://github.com/Blvckjs96)

![React](https://img.shields.io/badge/React_19-20232A?style=flat-square&logo=react&logoColor=61DAFB)
![Vite](https://img.shields.io/badge/Vite_7-646CFF?style=flat-square&logo=vite&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-000000?style=flat-square&logo=three.js&logoColor=white)
![TailwindCSS](https://img.shields.io/badge/Tailwind_v4-0F172A?style=flat-square&logo=tailwindcss&logoColor=38BDF8)
![Node.js](https://img.shields.io/badge/Node.js-339933?style=flat-square&logo=node.js&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-3ECF8E?style=flat-square&logo=supabase&logoColor=white)

</div>

---

## Introduction

Most portfolios tell you what a developer *can* do. This one shows it.

A personal portfolio with a 3D hero, an experience timeline and a contact form that emails the owner.

## Features

- **Interactive 3D Graphics**: Powered by Three.js and React Three Fiber for WebGL-rendered visuals
- **Smooth Animations**: Framer Motion for fluid transitions and scroll-driven interactions
- **Responsive Design**: Fully responsive layout using Tailwind CSS v4
- **3D Globe**: Interactive globe component using COBE
- **Contact Form**: Validated, rate-limited, sends one EmailJS notification to the owner; no auto-reply
- **Persistent Submissions**: Every inquiry logged to Supabase — nothing lost, queryable anytime
- **Project Showcase**: Dynamic project gallery with detailed modal views
- **Experience Timeline**: Visual timeline of professional experiences

### AI Proposal Flow

```mermaid
flowchart LR
    A(["Client describes idea"]) --> B["POST /api/analyze"]
    B --> C[/"LLM Engine\n(cloud, streamed)"/]
    C -->|SSE token stream| D(["Proposal Card\nscope · timeline · budget"])
    D -->|Confirm| E["POST /api/contact"]
    E --> F[("Supabase\nsubmissions")]
    E --> G[["EmailJS\nnotification + auto-reply"]]

    style A fill:#0f172a,stroke:#33c2cc,color:#e2e8f0
    style C fill:#0f172a,stroke:#33c2cc,color:#e2e8f0
    style D fill:#0f172a,stroke:#33c2cc,color:#e2e8f0
    style F fill:#0f172a,stroke:#3ecf8e,color:#e2e8f0
    style G fill:#0f172a,stroke:#475569,color:#e2e8f0
```

> Rate limited. DNS MX validation on every email. No fake domains, no spam.

## Tech Stack

### Core Technologies

| Technology | Version | Role |
|-----------|---------|------|
| ![React](https://img.shields.io/badge/React-20232A?style=flat-square&logo=react&logoColor=61DAFB) | 19.1.1 | UI framework with concurrent rendering |
| ![Vite](https://img.shields.io/badge/Vite-646CFF?style=flat-square&logo=vite&logoColor=white) | 7.1.2 | Build tool, instant HMR |
| ![Three.js](https://img.shields.io/badge/Three.js-000000?style=flat-square&logo=three.js&logoColor=white) | 0.179.1 | WebGL 3D rendering |

### 3D & Animation

| Technology | Role |
|-----------|------|
| ![R3F](https://img.shields.io/badge/@react--three/fiber-20232A?style=flat-square&logo=react&logoColor=61DAFB) | React renderer for Three.js |
| ![Drei](https://img.shields.io/badge/@react--three/drei-20232A?style=flat-square&logo=react&logoColor=white) | Helpers and abstractions for R3F |
| ![Framer Motion](https://img.shields.io/badge/Framer_Motion-0055FF?style=flat-square&logo=framer&logoColor=white) | Scroll-driven animations and transitions |
| ![COBE](https://img.shields.io/badge/COBE-000000?style=flat-square) | 5kb WebGL globe |

### Styling & UI

| Technology | Role |
|-----------|------|
| ![Tailwind](https://img.shields.io/badge/Tailwind_CSS_v4-0F172A?style=flat-square&logo=tailwindcss&logoColor=38BDF8) | CSS-first utility framework |
| ![tailwind-merge](https://img.shields.io/badge/tailwind--merge-0F172A?style=flat-square) | Class conflict resolution |

### Backend & Infrastructure

| Technology | Role |
|-----------|------|
| ![Node.js](https://img.shields.io/badge/Node.js-339933?style=flat-square&logo=node.js&logoColor=white) | ESM server, API layer |
| ![Express](https://img.shields.io/badge/Express-000000?style=flat-square&logo=express&logoColor=white) | REST endpoints with rate limiting |
| ![Supabase](https://img.shields.io/badge/Supabase-3ECF8E?style=flat-square&logo=supabase&logoColor=white) | PostgreSQL — persistent submission logs |
| Cloud LLM | Real-time AI via SSE streaming |
| ![EmailJS](https://img.shields.io/badge/EmailJS-FF6B35?style=flat-square) | Dual-template email delivery |

## Key Components

- **Hero Section**: Eye-catching landing with 3D room scene and animated role switcher
- **About Section**: Interactive WebGL globe, tech orbit rings, and timezone display
- **Projects Section**: Portfolio projects with detailed modal views and live/repo links
- **Experiences Section**: Scroll-driven timeline with animated progress fill

---

<div align="center">

**Available for freelance work.**  
Reach out through the [contact form](https://portfolio3d-xem2.onrender.com/#contact) — My solution will scope your project before I even reply.

</div>

## Cloudflare Worker preview (Phase 1)

Production still runs on Render (`server.js`). The `worker/` directory is the Cloudflare version: one Worker serving the built site and `/api/*`, with a D1 database for leads. Nothing here is deployed.

```bash
npm run worker:migrate          # create the local D1 tables (.wrangler/ is local state)
echo "ADMIN_SECRET=pick-something" > .dev.vars
npm run worker:dev              # build, then http://localhost:8787 (admin at /admin)
npm test
```

Secrets to set on Cloudflare before cutover (`wrangler secret put`): `ADMIN_SECRET`, `CONTACT_TO_EMAIL`, `CONTACT_FROM_EMAIL`, `RESEND_API_KEY`, `TURNSTILE_SECRET` (plus `VITE_TURNSTILE_SITE_KEY` in `.env` or the shell at build time: `vite build` stops without it). Without the email keys the Worker stores the lead and records `notify_status = mock`; without the Turnstile key the check is skipped. `wrangler.jsonc` holds a placeholder D1 id until the database is created.
