import { useState } from 'react';
import { categorizeQueue, encodeState } from '../engine/stateEncoder';
import type { Phase } from '../types/index';

export function HowItWorksPage() {
  const [n, setN] = useState(1);
  const [s, setS] = useState(4);
  const [e, setE] = useState(8);
  const [w, setW] = useState(2);
  const [phase, setPhase] = useState<Phase>('NS');

  const encodedKey = encodeState({ N: n, S: s, E: e, W: w }, phase);

  return (
    <div className="space-y-6 max-w-4xl ss-animate-in">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          How SmartSignal AI Works
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Academic documentation and viva preparation guide explaining the simulation, tabular Q-Learning algorithm, safety controller, fair evaluation, and Generative AI layer.
        </p>
      </div>

      <DocSection num="01" title="The Problem">
        <p>
          Traditional fixed-timer traffic signals cycle through predetermined green durations regardless of real-time demand. When commuter traffic is heavily unbalanced (for example, morning inbound lanes saturated while cross streets are nearly empty), equal green allocation wastes usable road capacity and increases average waiting time. Adaptive control observes live queue lengths and adjusts phase switching dynamically inside a safe simulation environment before any real-world deployment could ever be considered.
        </p>
      </DocSection>

      <DocSection num="02" title="Reinforcement Learning Basics">
        <div className="grid sm:grid-cols-2 gap-3 text-xs">
          {[
            ['Agent', 'The Q-Learning controller that requests KEEP or SWITCH decisions.'],
            ['Environment', 'The four-way simulated intersection with vehicle queues and lights.'],
            ['State (s)', 'Discretized queue buckets (N, S, E, W) plus the active green phase.'],
            ['Action (a)', 'Either KEEP the current green phase or request SWITCH.'],
            ['Reward (r)', 'Negative count of waiting vehicles (−waiting); closer to 0 is better.'],
            ['Policy (π)', 'Rule mapping a state to an action (ε-greedy in training, greedy ε=0 in evaluation).'],
            ['Q-Table', '162 × 2 lookup table storing estimated long-term value Q(s, a).'],
            ['Exploration vs Exploitation', 'Exploring tries random actions early; exploiting picks the highest learned Q-value.'],
            ['Learning Rate (α)', 'Step size controlling how strongly new rewards update prior Q-values.'],
            ['Discount Factor (γ)', 'Weight placed on future waiting-time reductions compared to immediate reward.'],
          ].map(([term, desc]) => (
            <div key={term} className="ss-subpanel p-3.5">
              <div className="font-semibold text-slate-900 dark:text-slate-100">{term}</div>
              <div className="text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">{desc}</div>
            </div>
          ))}
        </div>
      </DocSection>

      <DocSection num="03" title="System Architecture">
        <div className="ss-subpanel font-mono text-xs leading-7 p-4 overflow-x-auto">
          <div>Traffic Simulation → State Processor → Q-Learning Agent (↔ Q-Table)</div>
          <div>→ Safe Signal Controller → Environment Update → Reward Calculation</div>
          <div>→ Q-Table Update (during training only) → Repeat every 1s</div>
          <div className="mt-2 pt-2 border-t border-slate-200 dark:border-white/[0.08] text-violet-700 dark:text-[#A78BFA]">
            Separate Layer: Gemini Traffic Analyst receives structured JSON snapshots & saved metrics. It never controls the signals directly.
          </div>
        </div>
      </DocSection>

      <DocSection num="04" title="State Representation (162 Discrete States)">
        <p>
          Queue counts are discretized into LOW (0–2), MEDIUM (3–6), and HIGH (7+) so tabular Q-Learning stays compact and learnable: <strong>3 × 3 × 3 × 3 × 2 = 162</strong> unique states. Note that exact elapsed green time is managed by the Safe Signal Controller outside this compact state key — a documented simplification of tabular Q-Learning.
        </p>

        <div className="ss-subpanel p-4 space-y-3.5">
          <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
            Interactive State Encoder Sandbox
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3.5">
            {[
              ['North', n, setN],
              ['South', s, setS],
              ['East', e, setE],
              ['West', w, setW],
            ].map(([label, val, setter]) => (
              <label key={label as string} className="block space-y-1.5 text-xs">
                <span className="text-slate-600 dark:text-slate-400 font-mono tabular-nums">
                  {label as string}: {val as number} ({categorizeQueue(val as number)})
                </span>
                <input
                  type="range"
                  min={0}
                  max={12}
                  value={val as number}
                  onChange={(ev) => (setter as (x: number) => void)(Number(ev.target.value))}
                  className="w-full accent-[#14B8A6]"
                />
              </label>
            ))}
            <label className="block space-y-1.5 text-xs">
              <span className="text-slate-600 dark:text-slate-400">Phase</span>
              <select
                value={phase}
                onChange={(ev) => setPhase(ev.target.value as Phase)}
                className="ss-input w-full px-2 py-1 text-xs"
              >
                <option value="NS">NS (North–South)</option>
                <option value="EW">EW (East–West)</option>
              </select>
            </label>
          </div>
          <div className="font-mono text-sm font-semibold text-teal-700 dark:text-[#2DD4BF] pt-1">
            Encoded Key: {encodedKey}
          </div>
        </div>
      </DocSection>

      <DocSection num="05" title="Actions & Safety Constraints">
        <p>
          The agent chooses between <strong>KEEP</strong> (request staying on the active green phase) and <strong>SWITCH</strong> (request transitioning to the perpendicular phase). The deterministic Safe Signal Controller always overrides invalid requests: minimum green (5s default), maximum green (30s default), mandatory yellow clearance (3s default), and all-red clearance (1s default). Perpendicular phases can never be green simultaneously.
        </p>
      </DocSection>

      <DocSection num="06" title="Reward Function">
        <div className="ss-subpanel font-mono text-sm text-teal-700 dark:text-[#2DD4BF] px-4 py-3">
          Reward = −(number of waiting vehicles)
        </div>
        <p>
          A reward closer to zero is preferable. For example, State A with 4 waiting vehicles yields reward −4, while State B with 15 waiting vehicles yields reward −15. Optional reward shaping is disabled by default so results strictly reflect the core academic reward. Note that minimizing waiting count alone does not guarantee equal fairness across every minor approach.
        </p>
      </DocSection>

      <DocSection num="07" title="Q-Learning Update Equation & Worked Example">
        <div className="ss-subpanel font-mono text-sm text-teal-700 dark:text-[#2DD4BF] px-4 py-3">
          Q(s, a) ← Q(s, a) + α [ r + γ · max Q(s′, a′) − Q(s, a) ]
        </div>
        <div className="rounded-lg border border-amber-500/25 bg-amber-500/[0.07] p-4 space-y-2 text-xs leading-relaxed">
          <div className="font-semibold text-amber-800 dark:text-amber-300">
            Illustrative Numerical Example (not a measured training result)
          </div>
          <p>
            Old Q-value = −5, Learning rate α = 0.10, Reward r = −3, Discount factor γ = 0.95, Best next Q-value max Q(s′, a′) = −4.
          </p>
          <div className="font-mono text-slate-900 dark:text-slate-100">
            New Q(s, a) = −5 + 0.10 × [ −3 + (0.95 × −4) − (−5) ]
            <br />
            = −5 + 0.10 × [ −3 − 3.8 + 5 ] = −5 + 0.10 × (−1.8) = <strong>−5.18</strong>
          </div>
        </div>
      </DocSection>

      <DocSection num="08" title="Training Pseudocode">
        <pre className="ss-subpanel font-mono text-xs leading-relaxed p-4 overflow-x-auto text-slate-700 dark:text-slate-300">
{`initialize Q[162 states][KEEP, SWITCH] = 0
for episode = 1 to numEpisodes:
    seed = baseSeed + (episode - 1) * 31
    schedule = generatePoissonSchedule(scenario, seed, duration)
    reset Environment with schedule
    s = encodeState(queues, currentPhase)
    while not episodeComplete:
        a = epsilonGreedy(Q, s, epsilon, rng)
        applied = safeSignalController.applyAction(a)
        env.step(decisionInterval)
        r = -countWaitingVehicles()
        sNext = encodeState(queues, currentPhase)
        if isTerminal:
            target = r
        else:
            target = r + gamma * max(Q[sNext][KEEP], Q[sNext][SWITCH])
        Q[s][a] = Q[s][a] + alpha * (target - Q[s][a])
        s = sNext
    epsilon = max(minEpsilon, epsilon * epsilonDecay)
    record actual episode metrics`}
        </pre>
      </DocSection>

      <DocSection num="09" title="Fair Comparison Methodology">
        <p>
          Each paired comparison generates one immutable Poisson arrival schedule per seed using a Mulberry32 PRNG and clones it independently for the Fixed Timer and the frozen Q-Learning Agent (ε = 0). Both run under identical duration, initial conditions, and safety rules so random calls can never diverge between controllers. Multi-seed evaluations report means and sample standard deviations without claiming unverified statistical significance.
        </p>
      </DocSection>

      <DocSection num="10" title="Generative AI Layer (Gemini)">
        <p>
          Gemini operates through a secure server-side API route using structured JSON context and a strict system instruction. It explains recorded decisions, analyzes congestion bottlenecks, compares measured metrics, and drafts academic reports. Because generated text can still contain inaccuracies, all conclusions should be checked against the recorded metrics.
        </p>
      </DocSection>

      <DocSection num="11" title="Known Limitations">
        <ul className="list-disc pl-5 space-y-1.5">
          <li>Single simulated four-way intersection with straight-moving vehicles only.</li>
          <li>Discrete queue categories (LOW/MEDIUM/HIGH) discard exact vehicle counts and elapsed green time.</li>
          <li>Simplified microscopic car-following physics without lane changes, pedestrians, or cyclists.</li>
          <li>No live sensors, camera feeds, or real-world traffic safety certification.</li>
          <li>Results depend strongly on traffic scenario, seed choice, and hyperparameters; AI is not guaranteed to beat Fixed Timer on every scenario.</li>
          <li>Emergency priority is an optional rule-based extension rather than a learned RL behavior.</li>
          <li>Gemini explanations require human verification.</li>
        </ul>
      </DocSection>

      <DocSection num="12" title="Future Improvements">
        <p>
          Potential extensions include Deep Q-Networks (DQN) for continuous state spaces, multi-intersection coordination using Multi-Agent RL, dedicated turning lanes and pedestrian-aware phases, computer-vision vehicle detection, real-world traffic dataset calibration, and fairness-aware reward functions that penalize excessive wait times on minor approaches.
        </p>
      </DocSection>
    </div>
  );
}

function DocSection({
  num,
  title,
  children,
}: {
  num: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="ss-panel p-6 space-y-3">
      <h3 className="text-[15px] font-semibold tracking-tight text-slate-900 dark:text-slate-100 flex items-baseline gap-2">
        <span className="font-mono text-xs text-teal-700 dark:text-[#2DD4BF]">{num}</span>
        <span>{title}</span>
      </h3>
      <div className="text-sm leading-relaxed text-slate-600 dark:text-slate-300 space-y-3">
        {children}
      </div>
    </section>
  );
}
