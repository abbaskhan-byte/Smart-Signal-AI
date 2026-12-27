# SmartSignal AI — Architecture

## High-Level Data Flow

```mermaid
flowchart TD
  Env[TrafficEnvironment\nLayer 1: Pure Simulation] --> Enc[StateEncoder\n162 Discrete States]
  Enc --> Agent[QLearningAgent / FixedTimer\nLayer 2: Controller]
  Agent --> Safety[SafeSignalController\nMin/Max Green, Yellow, All-Red]
  Safety --> Env
  Env --> Metrics[Central Metrics & Reward\nR = -waitingVehicles]
  Metrics -->|Training only| Agent
  Env -->|Read-only state| Canvas[IntersectionCanvas\nLayer 3: HTML Canvas]
  Env -->|Snapshots & Saved Experiments| Storage[(Browser localStorage)]
  Storage --> API[/api/analyze-traffic\nServer-side Express / Vercel/]
  API --> Gemini[Gemini API\n@google/genai Interactions]
```

## Module Responsibilities

| Path | Responsibility |
| --- | --- |
| `src/types/index.ts` | Shared TypeScript interfaces for simulation, RL, scenarios, experiments, settings |
| `src/engine/seededRandom.ts` | Mulberry32 deterministic PRNG |
| `src/engine/stateEncoder.ts` | `LOW`/`MEDIUM`/`HIGH` queue discretization, 162-state key generator, deterministic explanation helper |
| `src/engine/rewardCalculator.ts` | Core `R = -waitingVehicles` reward (optional shaping disabled by default) |
| `src/engine/signalController.ts` | `SafeSignalController` enforcing min/max green, yellow, all-red, and emergency override |
| `src/engine/fixedTimerController.ts` | Traditional fixed-duration baseline controller |
| `src/engine/qLearningAgent.ts` | Tabular Q-Table, exact Bellman update, terminal handling, ε-greedy policy, JSON validation |
| `src/engine/arrivalSchedule.ts` | Deterministic Poisson arrival generator + schedule cloning for fair comparisons |
| `src/engine/trafficEnvironment.ts` | Framework-independent fixed-timestep (`0.1s`) intersection physics & bounded event log |
| `src/engine/metrics.ts` | Single central calculator for wait times, throughput, reward, improvement %, mean/SD |
| `src/engine/experimentRunner.ts` | Training episode runner & paired comparison orchestrator |
| `src/workers/trainingWorker.ts` | Background Web Worker preventing UI freezes during training |
| `src/components/simulation/IntersectionCanvas.tsx` | Read-only DPR-scaled HTML Canvas 2D renderer |
| `src/services/storage.ts` | Safe `localStorage` persistence with validation and fallback |
| `src/services/geminiClient.ts` | Browser client calling `/api/health` and `/api/analyze-traffic` |
| `server.ts` / `api/analyze-traffic.ts` | Server-side Gemini Interactions API endpoint with validation & rate limiting |

## Security Boundaries

- `GEMINI_API_KEY` exists solely in server-side environment variables (`process.env`).
- Browser code never imports `@google/genai` and contains no API key UI.
- Server endpoint validates `actionType`, payload size (`32 KB` max context), question length (`1200` chars), and applies per-IP rate limiting (`20 req/min` in Express dev/prod server).
