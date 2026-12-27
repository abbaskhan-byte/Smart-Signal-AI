# SmartSignal AI — Testing Plan & Report Template

## Running Automated Unit & Integration Tests

```bash
npm test
```

Tests live in `src/engine/engine.test.ts` and execute via Node's built-in test runner (`node:test`) with `tsx`.

## Automated Test Case Inventory

| ID | Description | Expected Result | Status | Notes |
| --- | --- | --- | --- | --- |
| UT-01–03 | Queue categorization (LOW 0–2, MEDIUM 3–6, HIGH 7+) | Exact bucket boundaries | Verified (Pass) | Pure logic (`npx tsx --test`) |
| UT-04 | Deterministic state encoding/decoding & 162 states | `N:LOW\|S:MEDIUM\|E:HIGH\|W:LOW\|P:NS`, 162 unique keys | Verified (Pass) | Pure logic |
| UT-05 | Q-Table initialization | 162 entries initialized to 0 | Verified (Pass) | Pure logic |
| UT-06 | Q-Learning Bellman update formula | Matches worked example (`-5.18`) | Verified (Pass) | Pure logic |
| UT-07 | Epsilon-greedy exploitation (`ε = 0`) | Selects highest Q-value action | Verified (Pass) | Pure logic |
| UT-08 | Seeded PRNG reproducibility | Identical sequences for identical seed | Verified (Pass) | Mulberry32 |
| UT-09 | Negative reward calculation | `0 → 0`, `3 → -3`, `12 → -12` | Verified (Pass) | Core reward |
| UT-10 | Terminal Q-update | Ignores next-state bootstrap term | Verified (Pass) | Pure logic |
| UT-11–15 | Signal safety controller rules | Min/max green, yellow, all-red, no conflicting greens | Verified (Pass) | Safety invariant |
| UT-16 | Fixed timer cycle | Transitions through NS → Yellow → All-Red → EW | Verified (Pass) | Baseline |
| UT-17–18 | Paired schedule cloning & independence | Identical spawned vehicle counts; mutating clone doesn't affect original | Verified (Pass) | Fairness |
| UT-19–20 | Improvement %, mean, std dev, zero-division guard | Returns `null` when Fixed wait is `0`; honest negative values | Verified (Pass) | Metrics |
| IT-01 | Short training episode integration | Explores states, updates Q-Table, decays ε | Verified (Pass) | End-to-end engine |
| IT-02 | Config & Q-Table JSON validation | Accepts valid configs/tables; rejects invalid | Verified (Pass) | Validation |
| UT-23 | Delayed MDP causality & action masking | First transition emitted at t=2; minGreen/clearance locked; truthful `modelStatus` | Verified (Pass) | Regression test |
| UT-24 | `resetStatistics()` accuracy | Clears active vehicle wait times and resets elapsed throughput clock | Verified (Pass) | Regression test |
| UT-25 | Multi-seed signal safety invariant | Zero conflicting greens across normal, heavy, and emergency runs | Verified (Pass) | Regression test |
| UT-26 | Heavy traffic vehicle spacing invariant | Non-overlap gap (`>= MIN_GAP`) maintained across all lanes | Verified (Pass) | Regression test |
| UT-27 | Strict Q-Table import validation | Rejects arrays, nulls, and malformed entry objects | Verified (Pass) | Regression test |

*Latest automated test run: `19/19 passed, 0 failed` (`npx --yes tsx --test src/engine/engine.test.ts`).*

## Manual Testing Checklist

- [x] Navigation between all 8 pages + Settings works without broken links or console errors.
- [x] Responsive layout works on desktop (1440×900) and mobile (390×844) with collapsible drawer.
- [x] Live Simulation canvas renders roads, markings, crosswalks, R/Y/G lights, and vehicles.
- [x] Cars stop smoothly on red and cross on green without overlapping.
- [x] Training Lab runs in Web Worker, updates all charts from real episodes (including state coverage & exploration/exploitation bar), and supports visited-only Q-Table filtering.
- [x] AI vs Fixed Timer displays identical traffic inputs, clean canvas controller labels, and honest improvement % (including negative).
- [x] AI Traffic Analyst server endpoint (`/api/analyze-traffic`) validates inputs and returned structured Gemini analysis grounded in supplied metrics; simulation works independently without requiring the API.
- [x] Experiment History persists across browser refresh in `localStorage`.
- [x] Production build (`compile_applet`) and TypeScript check (`tsc --noEmit`) complete cleanly.
