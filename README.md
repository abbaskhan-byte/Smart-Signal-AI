# SmartSignal AI

**Intelligent Traffic Management through Reinforcement Learning and Generative AI**  
*Every second counts. Let intelligence take the lead.*

SmartSignal AI is an interactive educational traffic simulation and decision-support web application built for a university Artificial Intelligence final project. It combines a deterministic four-way intersection simulator, genuine tabular Q-Learning, a traditional fixed-timer baseline, fair paired experimental comparisons, and an optional server-side Gemini AI Traffic Analyst.

> **Disclaimer:** SmartSignal AI is an educational traffic simulation and research demonstration. It is not a certified real-world traffic control system. All metrics come from simulated demand rather than live sensors or city traffic feeds.

---

## Key Features

- **Live Four-Way Intersection Simulation (HTML Canvas)** — Real-time top-down rendering of roads, lane markings, zebra crossings, stop lines, R/Y/G traffic lights, moving vehicles, queues, and an optional emergency vehicle priority extension.
- **Genuine Tabular Q-Learning Engine** — Independent TypeScript RL module with 162 discrete states (`3 × 3 × 3 × 3 × 2`), two actions (`KEEP` / `SWITCH`), core negative waiting-vehicle reward (`R = −waiting`), exact Bellman update, ε-greedy exploration with seeded tie-breaking, and background **Web Worker** training.
- **Safe Signal Controller** — Deterministic safety layer enforcing minimum green, maximum green, mandatory yellow clearance, all-red clearance, and prevention of conflicting green phases.
- **Fair Paired Comparisons (AI vs Fixed Timer)** — Pre-generates immutable Poisson arrival schedules and replays cloned copies independently for both controllers under frozen evaluation (`ε = 0`). Supports multi-seed batch runs with means, standard deviations, honest negative results, and CSV/JSON exports.
- **Traffic Scenarios (A–G)** — Normal City, Morning Rush Hour, Evening Rush Hour, Heavy Traffic, Unbalanced Traffic, Emergency Vehicle Priority (labeled as rule-based extension), and a validated Custom Scenario builder.
- **AI Traffic Analyst (Gemini)** — Server-side Express & Vercel serverless integration using the official `@google/genai` SDK (`ai.interactions.create`). Generates decision explanations, congestion analyses, paired comparison interpretations, and 10-section academic Markdown reports from structured simulation JSON.
- **Experiment History & Settings** — Searchable, filterable, sortable browser-local persistence (`localStorage`), Q-Table export/import validation, dark/light theme toggle, and full academic explainability page (`How It Works`).

---

## Technology Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide React, Recharts, HTML Canvas 2D
- **Simulation & RL:** Pure TypeScript engine (`src/engine/`), Mulberry32 seeded PRNG, Web Worker (`src/workers/trainingWorker.ts`)
- **Backend / Generative AI:** Express (`server.ts`), Vercel Serverless (`api/analyze-traffic.ts`), `@google/genai` SDK
- **Storage:** Browser `localStorage` (no database or login required)
- **Testing:** Node.js built-in test runner (`node:test` + `tsx`)

---

## Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` (optional — core simulation and Q-Learning work fully without a Gemini key):
   ```bash
   cp .env.example .env
   ```
3. Configure environment variables in `.env`:
   ```env
   GEMINI_API_KEY="YOUR_SERVER_SIDE_GEMINI_KEY"
   GEMINI_MODEL="gemini-helium"
   ```
4. Start the development server:
   ```bash
   npm run dev
   ```
5. Run unit & integration tests:
   ```bash
   npm test
   ```
6. Build for production:
   ```bash
   npm run build
   ```

---

## Deployment (Vercel)

This repository includes `vercel.json` and `api/analyze-traffic.ts` so the frontend and server-side Gemini endpoint deploy together on Vercel:

1. Push the repository to GitHub (ensure `.env` is ignored and no secrets are committed).
2. Import the repository in Vercel.
3. Add `GEMINI_API_KEY` (and optional `GEMINI_MODEL`) under **Project Settings → Environment Variables**.
4. Deploy. Even if an evaluator does not configure a Gemini key, the core simulation, Q-Learning training, paired comparisons, and history remain 100% functional, and the AI Traffic Analyst displays an explicit service notice.

---

## Limitations & Future Work

- Single simulated four-way intersection with straight-moving vehicles only.
- Discrete queue buckets (`LOW`/`MEDIUM`/`HIGH`) simplify the state space and omit exact elapsed green time.
- Results depend on scenario, seed, and hyperparameters; Q-Learning is not guaranteed to outperform Fixed Timer on every configuration.
- Emergency priority is a rule-based override, not learned by the core 2-action RL agent.
- Future work: DQN / continuous states, multi-intersection MARL, turning movements, pedestrian phases, and real-world calibrated datasets.
