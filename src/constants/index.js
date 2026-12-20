export const mySocials = [
  {
    name: "Linkedin",
    href: "https://www.linkedin.com/in/jason-nguyen-65054527a/",
    icon: "/assets/socials/linkedIn.svg",
  },
  {
    name: "GitHub",
    href: "https://github.com/Blvckjs96",
    icon: "/assets/socials/github.svg",
  },
];

export const featuredProjects = [
  {
    id: "argo",
    flagship: true,
    title: "Argo",
    status: "In development. Full case study coming.",
    summary:
      "A personal assistant that runs local-first, on your own machine. Argo asks for your approval before it acts on anything that matters.",
    points: [
      "Local-first: your machine comes first, not a remote service.",
      "Plugins are chosen per machine, so each setup only carries what it needs.",
      "An approval gate sits in front of actions: Argo proposes, you decide.",
      "On lighter machines it can use a cloud model with your own API key.",
    ],
  },
  {
    id: "ai-therapist",
    title: "AI Therapist",
    status: "Team project",
    summary: "Multimodal emotion recognition system.",
    points: [
      "Trained an EfficientFace-based facial emotion model reaching 85.72% accuracy on the RAF-DB dataset, processing 30 FPS in real time.",
      "Integrated a multimodal pipeline combining OpenFace, PyTorch, BERT and Whisper.",
    ],
  },
  {
    id: "musicbox",
    title: "MusicBox Interactive",
    status: "Senior capstone, team of 3",
    summary: "Atmospheric chemistry in a web app. I led the front end and helped bring NCAR's C++ solver to JavaScript.",
    points: [
      "Built the React interface: set up a simulation, run it and read the charts (Redux, Recharts).",
      "Set up the first JavaScript build of the C++ MUSICA library with CMake and Node-API, merged into NCAR's open-source repository.",
      "Solved with my teammates what broke between C++ and JavaScript: memory layout across grid cells, crashes when native objects were freed, versions drifting between builds.",
      "In our study with 19 participants, 73% completed the tasks on their own and 89% with guidance. On the earlier interface, nobody did.",
    ],
  },
  {
    id: "feathers-n-fins",
    title: "Feathers N' Fins POS System",
    status: "6-week university team project",
    summary: "Restaurant point-of-sale system. I was the front-end team lead.",
    points: [
      "Led a 2-person frontend team across a 3-sprint Agile cycle, delivering 5 user interfaces (Manager, Cashier, Customer, Kitchen, Menu Board).",
      "Implemented accessibility features based on WCAG 2.1: Google Translate API (10+ languages), font scaling up to 200%, and high contrast modes.",
      "Deployed the system on AWS with a PostgreSQL backend and ran user testing with 15 test users.",
    ],
  },
];

// oldest first: the timeline in the scene runs left to right
export const experiences = [
  {
    title: "Bachelor of Computer Science",
    short: "BS Computer Science",
    job: "Texas A&M University",
    date: "2023 - 2025",
    year: "2023",
    contents: [
      "Bachelor of Computer Science, Texas A&M University, 2023 - 2025. Graduated.",
      "Associate of Computer Science, Houston Community College, 2020 - 2022.",
    ],
  },
  {
    title: "Freelance Full-Stack Developer",
    short: "Freelance Full-Stack Developer",
    job: "Self-Employed",
    date: "Jan 2023 - Present",
    year: "2023",
    contents: [
      "Built and deployed full-stack web applications for small businesses using React, Node.js and PostgreSQL, with JWT authentication and HTTPS encryption.",
      "Designed databases and RESTful APIs for performance and mobile responsiveness.",
    ],
  },
  {
    title: "Software Development Intern",
    short: "Software Development Intern",
    job: "SuperINTRO",
    date: "Nov 2024 - Jan 2025",
    year: "2024",
    contents: [
      "Developed real-time voice processing features using Twilio and OpenAI APIs.",
      "Built responsive user interfaces with React and TypeScript.",
      "Designed MongoDB schemas supporting core platform functionality.",
      "Built RESTful APIs and debugged complex challenges across frontend and backend.",
    ],
  },
  {
    title: "Full-Stack Developer",
    short: "Full-Stack Developer",
    job: "Engenium (CTO)",
    date: "Dec 2025 - Present",
    year: "2025",
    contents: [
      "Built an AI-powered RAG system with a FastAPI backend, integrating the ChromaDB vector database and the Perplexity API for document retrieval.",
      "Developed a cross-platform Electron desktop app using React 19, TypeScript and Tailwind CSS, with a real-time streaming chat interface.",
      "Architected a multi-service system with Redis persistence and OAuth2 app integrations for Jira, Slack and Confluence.",
    ],
  },
];
