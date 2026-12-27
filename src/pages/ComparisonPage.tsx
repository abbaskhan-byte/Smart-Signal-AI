import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Download,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Save,
  Sparkles,
  Zap,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ChartTooltip } from '../components/common/ChartTooltip';
import { InfoTooltip } from '../components/common/InfoTooltip';
import { IntersectionCanvas } from '../components/simulation/IntersectionCanvas';
import { cloneArrivalSchedule, generateScenarioSchedule } from '../engine/arrivalSchedule';
import { runPairedComparison } from '../engine/experimentRunner';
import { FixedTimerController } from '../engine/fixedTimerController';
import { QLearningAgent } from '../engine/qLearningAgent';
import { PRESET_SCENARIOS } from '../engine/scenarios';
import { TrafficEnvironment } from '../engine/trafficEnvironment';
import { downloadJsonFile, downloadTextFile, experimentToCsv } from '../services/exportUtils';
import type {
  ModelStatus,
  PairedComparisonResult,
  QTableData,
  RewardConfig,
  ScenarioConfig,
  SimulationMetrics,
  ThemeMode,
} from '../types/index';

interface ComparisonPageProps {
  scenario: ScenarioConfig;
  customScenario: ScenarioConfig;
  onSelectScenario: (s: ScenarioConfig) => void;
  qTable: QTableData;
  modelStatus: ModelStatus;
  episodesCompleted: number;
  exploredStates: number;
  savedModelName: string;
  defaultEvalEpisodes: number;
  showGridOnCharts: boolean;
  rewardConfig: RewardConfig;
  theme: ThemeMode;
  activeResult: PairedComparisonResult | null;
  onResultChange: (res: PairedComparisonResult) => void;
  onSaveExperiment: (res: PairedComparisonResult) => void;
  onAnalyzeResult: (res: PairedComparisonResult) => void;
  onGoToTraining: () => void;
}

export function ComparisonPage({
  scenario,
  customScenario,
  onSelectScenario,
  qTable,
  modelStatus,
  episodesCompleted,
  exploredStates,
  savedModelName,
  defaultEvalEpisodes,
  showGridOnCharts,
  rewardConfig,
  theme,
  activeResult,
  onResultChange,
  onSaveExperiment,
  onAnalyzeResult,
  onGoToTraining,
}: ComparisonPageProps) {
  const [seed, setSeed] = useState(42);
  const [duration, setDuration] = useState(scenario.duration);
  const [evalEpisodes, setEvalEpisodes] = useState(defaultEvalEpisodes);
  const [speed, setSpeed] = useState(2);
  const [runningLive, setRunningLive] = useState(false);
  const [runningBatch, setRunningBatch] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const initSchedule = useRef(generateScenarioSchedule(scenario, seed, duration));
  const fixedEnvRef = useRef(
    new TrafficEnvironment({
      scenario,
      seed,
      duration,
      schedule: cloneArrivalSchedule(initSchedule.current),
      rewardConfig,
      recordEvents: false,
      recordSeries: true,
    })
  );
  const aiEnvRef = useRef(
    new TrafficEnvironment({
      scenario,
      seed,
      duration,
      schedule: cloneArrivalSchedule(initSchedule.current),
      rewardConfig,
      recordEvents: false,
      recordSeries: true,
      modelStatus,
    })
  );
  const fixedCtrlRef = useRef(new FixedTimerController(scenario.timing.fixedGreenDuration));
  const aiCtrlRef = useRef(new QLearningAgent({ qTable, epsilon: 0, frozen: true, seed: seed + 7919 }));

  const [fixedLive, setFixedLive] = useState<SimulationMetrics>(() => fixedEnvRef.current.getMetrics());
  const [aiLive, setAiLive] = useState<SimulationMetrics>(() => aiEnvRef.current.getMetrics());

  const speedRef = useRef(speed);
  speedRef.current = speed;
  const runningRef = useRef(runningLive);
  runningRef.current = runningLive;
  const batchTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (batchTimerRef.current !== null) {
        window.clearTimeout(batchTimerRef.current);
        batchTimerRef.current = null;
      }
    };
  }, []);

  const isUntrained = modelStatus === 'untrained' || exploredStates === 0;
  const allScenarios = [...PRESET_SCENARIOS, customScenario];

  const resetPairedEnvs = (nextScenario: ScenarioConfig, nextSeed: number, nextDuration: number) => {
    setRunningLive(false);
    const baseSchedule = generateScenarioSchedule(nextScenario, nextSeed, nextDuration);
    initSchedule.current = baseSchedule;

    fixedCtrlRef.current = new FixedTimerController(nextScenario.timing.fixedGreenDuration);
    aiCtrlRef.current = new QLearningAgent({
      qTable,
      epsilon: 0,
      frozen: true,
      seed: nextSeed + 7919,
    });

    fixedEnvRef.current = new TrafficEnvironment({
      scenario: nextScenario,
      seed: nextSeed,
      duration: nextDuration,
      schedule: cloneArrivalSchedule(baseSchedule),
      rewardConfig,
      recordEvents: false,
      recordSeries: true,
    });
    aiEnvRef.current = new TrafficEnvironment({
      scenario: nextScenario,
      seed: nextSeed,
      duration: nextDuration,
      schedule: cloneArrivalSchedule(baseSchedule),
      rewardConfig,
      recordEvents: false,
      recordSeries: true,
      modelStatus,
    });
    setFixedLive(fixedEnvRef.current.getMetrics());
    setAiLive(aiEnvRef.current.getMetrics());
  };

  useEffect(() => {
    resetPairedEnvs(scenario, seed, duration);
  }, [qTable]);

  useEffect(() => {
    let rafId = 0;
    let lastFrame = performance.now();
    let uiAccum = 0;

    const tick = (now: number) => {
      const realDt = Math.min(0.1, (now - lastFrame) / 1000);
      lastFrame = now;

      if (runningRef.current && (!fixedEnvRef.current.isComplete || !aiEnvRef.current.isComplete)) {
        const simDt = realDt * speedRef.current;
        fixedEnvRef.current.step(simDt, fixedCtrlRef.current);
        aiEnvRef.current.step(simDt, aiCtrlRef.current);

        uiAccum += realDt;
        if (
          uiAccum >= 0.2 ||
          (fixedEnvRef.current.isComplete && aiEnvRef.current.isComplete)
        ) {
          uiAccum = 0;
          setFixedLive(fixedEnvRef.current.getMetrics());
          setAiLive(aiEnvRef.current.getMetrics());
        }

        if (fixedEnvRef.current.isComplete && aiEnvRef.current.isComplete) {
          setRunningLive(false);
          const singleRes = runPairedComparison({
            scenario,
            duration,
            seeds: [seed],
            qTable,
            modelSummary: {
              status: modelStatus,
              name: savedModelName,
              episodesCompleted,
              exploredStates,
              isUntrainedBaseline: isUntrained,
            },
            rewardConfig,
          });
          onResultChange(singleRes);
          setNotice('Paired live simulation completed and measured.');
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [scenario, duration, seed, qTable, modelStatus, savedModelName, episodesCompleted, exploredStates, isUntrained]);

  const handleRunBatch = () => {
    setRunningLive(false);
    setRunningBatch(true);
    setNotice(null);
    const count = Math.max(1, Math.min(50, Math.round(evalEpisodes)));
    const seeds = Array.from({ length: count }, (_, i) => seed + i * 17);

    if (batchTimerRef.current !== null) {
      window.clearTimeout(batchTimerRef.current);
    }

    batchTimerRef.current = window.setTimeout(() => {
      batchTimerRef.current = null;
      const result = runPairedComparison({
        scenario,
        duration,
        seeds,
        qTable,
        modelSummary: {
          status: modelStatus,
          name: savedModelName,
          episodesCompleted,
          exploredStates,
          isUntrainedBaseline: isUntrained,
        },
        rewardConfig,
      });
      onResultChange(result);
      setRunningBatch(false);
      setNotice(`Completed fair paired evaluation across ${count} identical arrival seed${count === 1 ? '' : 's'}.`);
    }, 30);
  };

  const handleSave = () => {
    if (!activeResult) return;
    onSaveExperiment(activeResult);
    setNotice(`Saved "${activeResult.name}" to Experiment History.`);
  };

  const firstEp = activeResult?.episodes[0] ?? null;
  const timeSeriesChartData = firstEp
    ? firstEp.fixedSeries.map((pt, idx) => {
        const aiPt = firstEp.aiSeries[idx];
        return {
          time: pt.time,
          fixedWait: pt.avgWaitTime,
          aiWait: aiPt?.avgWaitTime ?? null,
          fixedQueue: pt.totalQueue,
          aiQueue: aiPt?.totalQueue ?? null,
        };
      })
    : [];

  const barComparisonData = activeResult
    ? [
        {
          metric: 'Avg Wait (s)',
          Fixed: Number(activeResult.aggregate.fixedMeanWait.toFixed(2)),
          AI: Number(activeResult.aggregate.aiMeanWait.toFixed(2)),
        },
        {
          metric: 'Avg Queue',
          Fixed: Number(activeResult.aggregate.fixedMeanQueue.toFixed(2)),
          AI: Number(activeResult.aggregate.aiMeanQueue.toFixed(2)),
        },
        {
          metric: 'Max Queue',
          Fixed: Number(activeResult.aggregate.fixedMeanMaxQueue.toFixed(1)),
          AI: Number(activeResult.aggregate.aiMeanMaxQueue.toFixed(1)),
        },
        {
          metric: 'Switches',
          Fixed: Number(activeResult.aggregate.fixedMeanSwitches.toFixed(1)),
          AI: Number(activeResult.aggregate.aiMeanSwitches.toFixed(1)),
        },
      ]
    : [];

  const imp = activeResult?.aggregate.meanImprovementPct ?? null;

  return (
    <div className="space-y-6 ss-animate-in">
      {/* Header & Fair Test Indicator */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            AI vs Fixed Timer
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Fair paired test with identical traffic inputs — pre-generated Poisson arrival schedules replayed under identical safety constraints.
          </p>
        </div>
        <div className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
          Seed base: {seed} · ε = 0 (frozen policy)
        </div>
      </div>

      {/* Warning if model is untrained */}
      {isUntrained && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm text-amber-800 dark:text-amber-300">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              No trained Q-Table detected. Comparisons below will run as an explicitly labeled <strong>untrained baseline</strong> until you train or load a model.
            </span>
          </div>
          <button
            type="button"
            onClick={onGoToTraining}
            className="text-xs font-semibold underline hover:no-underline whitespace-nowrap"
          >
            Go to Training Lab
          </button>
        </div>
      )}

      {/* Controls */}
      <section className="ss-panel p-4 space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <label className="block space-y-1 col-span-2 lg:col-span-1">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Scenario</span>
            <select
              value={scenario.id}
              onChange={(e) => {
                const next =
                  e.target.value === 'custom'
                    ? customScenario
                    : PRESET_SCENARIOS.find((s) => s.id === e.target.value) ?? PRESET_SCENARIOS[0];
                onSelectScenario(next);
                setDuration(next.duration);
                resetPairedEnvs(next, seed, next.duration);
              }}
              className="ss-input w-full px-3 py-2 text-sm"
            >
              {allScenarios.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Base Seed</span>
            <input
              type="number"
              value={seed}
              onChange={(e) => {
                const parsed = Number(e.target.value);
                if (e.target.value === '' || !Number.isFinite(parsed)) return;
                const v = Math.floor(parsed);
                setSeed(v);
                resetPairedEnvs(scenario, v, duration);
              }}
              className="ss-input w-full font-mono tabular-nums px-3 py-2 text-sm"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Duration (s)</span>
            <input
              type="number"
              min={30}
              max={1800}
              step={30}
              value={duration}
              onChange={(e) => {
                const v = Math.max(30, Math.min(1800, Math.floor(Number(e.target.value) || 300)));
                setDuration(v);
                resetPairedEnvs(scenario, seed, v);
              }}
              className="ss-input w-full font-mono tabular-nums px-3 py-2 text-sm"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Paired Seeds (Batch)
            </span>
            <input
              type="number"
              min={1}
              max={50}
              value={evalEpisodes}
              onChange={(e) => setEvalEpisodes(Math.max(1, Math.min(50, Math.floor(Number(e.target.value) || 1))))}
              className="ss-input w-full font-mono tabular-nums px-3 py-2 text-sm"
            />
          </label>

          <div className="flex items-end">
            <button
              type="button"
              onClick={handleRunBatch}
              disabled={runningBatch}
              className="ss-btn-primary w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg disabled:opacity-50 whitespace-nowrap"
            >
              {runningBatch ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Zap className="w-4 h-4" />
              )}
              {runningBatch ? 'Evaluating...' : `Run ${evalEpisodes}-Seed Test`}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-white/[0.06]">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (fixedEnvRef.current.isComplete && aiEnvRef.current.isComplete) {
                  resetPairedEnvs(scenario, seed, duration);
                }
                setRunningLive((v) => !v);
              }}
              className="ss-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg"
            >
              {runningLive ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {runningLive ? 'Pause Visual Replay' : 'Start Visual Replay'}
            </button>
            <button
              type="button"
              onClick={() => resetPairedEnvs(scenario, seed, duration)}
              className="ss-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Replay
            </button>
            <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-[#0B131F] border border-slate-200 dark:border-white/[0.08]">
              {[1, 2, 4].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSpeed(s)}
                  className={`px-2 py-1 text-xs font-mono rounded-md transition-colors ${
                    speed === s
                      ? 'bg-white dark:bg-[#1A293B] text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {s}×
                </button>
              ))}
            </div>
          </div>

          {notice && (
            <span className="text-xs text-teal-700 dark:text-[#2DD4BF]">{notice}</span>
          )}
        </div>
      </section>

      {/* Split-screen Visual Paired Simulation */}
      <div className="grid md:grid-cols-2 gap-5">
        <div className="space-y-2.5">
          <div className="flex items-end justify-between px-1 pb-1.5 border-b border-slate-200 dark:border-white/[0.08]">
            <div>
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Traditional Baseline
              </div>
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Fixed Timer ({scenario.timing.fixedGreenDuration}s green cycle)
              </div>
            </div>
            <div className="text-right font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
              Wait: {fixedLive.avgWaitingTime.toFixed(2)}s · Passed: {fixedLive.vehiclesPassed}
            </div>
          </div>
          <IntersectionCanvas
            envRef={fixedEnvRef}
            theme={theme}
            compact
            label="FIXED TIMER"
            testId="comparison-fixed-canvas"
          />
        </div>

        <div className="space-y-2.5">
          <div className="flex items-end justify-between px-1 pb-1.5 border-b border-teal-500/35">
            <div>
              <div className="text-[11px] font-medium text-teal-700 dark:text-[#2DD4BF]">
                Adaptive RL Policy
              </div>
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Q-Learning Agent {isUntrained ? '(Untrained Baseline)' : '(Frozen, ε=0)'}
              </div>
            </div>
            <div className="text-right font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
              Wait: {aiLive.avgWaitingTime.toFixed(2)}s · Passed: {aiLive.vehiclesPassed}
            </div>
          </div>
          <IntersectionCanvas
            envRef={aiEnvRef}
            theme={theme}
            compact
            label="Q-LEARNING AI"
            testId="comparison-ai-canvas"
          />
        </div>
      </div>

      {/* Results Interface */}
      {activeResult && (
        <div className="space-y-5 pt-1">
          {/* Headline Outcome Banner */}
          <section className="ss-panel p-6">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="grid sm:grid-cols-3 gap-6 flex-1">
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Fixed Timer Mean Wait
                  </div>
                  <div className="font-mono tabular-nums text-3xl font-semibold text-slate-700 dark:text-slate-200 mt-1">
                    {activeResult.aggregate.fixedMeanWait.toFixed(2)}s
                  </div>
                  {activeResult.aggregate.fixedStdWait !== null && (
                    <div className="text-xs font-mono tabular-nums text-slate-500 mt-0.5">
                      SD ±{activeResult.aggregate.fixedStdWait.toFixed(2)}s
                    </div>
                  )}
                </div>

                <div>
                  <div className="text-xs text-teal-700 dark:text-[#2DD4BF]">
                    Q-Learning AI Mean Wait
                  </div>
                  <div className="font-mono tabular-nums text-3xl font-semibold text-teal-700 dark:text-[#2DD4BF] mt-1">
                    {activeResult.aggregate.aiMeanWait.toFixed(2)}s
                  </div>
                  {activeResult.aggregate.aiStdWait !== null && (
                    <div className="text-xs font-mono tabular-nums text-slate-500 mt-0.5">
                      SD ±{activeResult.aggregate.aiStdWait.toFixed(2)}s
                    </div>
                  )}
                </div>

                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center">
                    <span>Improvement (%)</span>
                    <InfoTooltip
                      label="Improvement formula"
                      content="((Fixed Avg Wait − AI Avg Wait) / Fixed Avg Wait) × 100. Positive means AI had lower waiting time; negative means AI performed worse."
                    />
                  </div>
                  <div
                    className={`font-mono tabular-nums text-3xl font-semibold mt-1 inline-flex items-center gap-1.5 ${
                      imp === null
                        ? 'text-slate-400'
                        : imp > 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : imp < 0
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-slate-400'
                    }`}
                  >
                    {imp !== null && imp > 0 && <ArrowDown className="w-6 h-6" />}
                    {imp !== null && imp < 0 && <ArrowUp className="w-6 h-6" />}
                    {imp === null ? 'N/A' : `${imp > 0 ? '+' : ''}${imp.toFixed(1)}%`}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5 whitespace-nowrap">
                    {imp === null
                      ? 'Undefined (Fixed wait was 0)'
                      : imp > 0
                        ? 'Winner: Q-Learning AI'
                        : imp < 0
                          ? 'Winner: Fixed Timer'
                          : 'Tie (equal mean wait)'}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleSave}
                  className="ss-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-lg whitespace-nowrap"
                >
                  <Save className="w-4 h-4" />
                  Save Experiment
                </button>
                <button
                  type="button"
                  onClick={() => onAnalyzeResult(activeResult)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium rounded-lg border border-violet-500/35 text-violet-700 dark:text-[#A78BFA] hover:bg-violet-500/10 transition-colors whitespace-nowrap"
                >
                  <Sparkles className="w-4 h-4" />
                  Ask AI Analyst
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadTextFile(
                      `smartsignal-${activeResult.scenario.id}-${activeResult.id}.csv`,
                      experimentToCsv(activeResult),
                      'text/csv;charset=utf-8'
                    )
                  }
                  className="ss-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg"
                >
                  <Download className="w-3.5 h-3.5" />
                  CSV
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadJsonFile(
                      `smartsignal-${activeResult.scenario.id}-${activeResult.id}.json`,
                      activeResult
                    )
                  }
                  className="ss-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg"
                >
                  <Download className="w-3.5 h-3.5" />
                  JSON
                </button>
              </div>
            </div>

            {activeResult.modelSummary.isUntrainedBaseline && (
              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-white/[0.06] text-xs text-amber-700 dark:text-amber-300">
                Note: This experiment evaluated an untrained Q-Table (all zeros). Train the agent first to measure learned performance.
              </div>
            )}
          </section>

          {/* All 10 Comparison Metrics Table */}
          <section className="ss-panel overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-white/[0.07] flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Paired Comparison Metrics (Mean across {activeResult.seeds.length} seed{activeResult.seeds.length === 1 ? '' : 's'})
              </h3>
              <span className="text-[11px] text-slate-500">
                Completed-vehicle wait excludes vehicles remaining at t={activeResult.duration}s; check Remaining count for potential truncation bias.
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200/80 dark:border-white/[0.07] text-[11px] font-medium text-slate-500">
                    <th className="px-5 py-2.5 text-left">Metric</th>
                    <th className="px-4 py-2.5 text-right">Fixed Timer</th>
                    <th className="px-4 py-2.5 text-right text-teal-700 dark:text-[#2DD4BF]">Q-Learning AI</th>
                    <th className="px-5 py-2.5 text-right">Difference (AI − Fixed)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05] font-mono text-xs tabular-nums">
                  {[
                    ['Average waiting time (completed)', activeResult.aggregate.fixedMeanWait, activeResult.aggregate.aiMeanWait, 's', 2],
                    ['Total accumulated waiting time', activeResult.aggregate.fixedTotalWait, activeResult.aggregate.aiTotalWait, 's', 1],
                    ['Vehicles passed', activeResult.aggregate.fixedMeanPassed, activeResult.aggregate.aiMeanPassed, '', 1],
                    ['Vehicles remaining at end', activeResult.aggregate.fixedMeanRemaining, activeResult.aggregate.aiMeanRemaining, '', 1],
                    ['Average queue length', activeResult.aggregate.fixedMeanQueue, activeResult.aggregate.aiMeanQueue, 'veh', 2],
                    ['Maximum observed queue length', activeResult.aggregate.fixedMeanMaxQueue, activeResult.aggregate.aiMeanMaxQueue, 'veh', 1],
                    ['Maximum waiting time', activeResult.aggregate.fixedMeanMaxWait, activeResult.aggregate.aiMeanMaxWait, 's', 2],
                    ['Throughput', activeResult.aggregate.fixedMeanThroughput, activeResult.aggregate.aiMeanThroughput, 'veh/min', 2],
                    ['Signal switches', activeResult.aggregate.fixedMeanSwitches, activeResult.aggregate.aiMeanSwitches, '', 1],
                    ['Cumulative reward', activeResult.aggregate.fixedMeanReward, activeResult.aggregate.aiMeanReward, '', 1],
                  ].map(([label, fVal, aVal, unit, decimals]) => {
                    const diff = (aVal as number) - (fVal as number);
                    return (
                      <tr key={label as string} className="hover:bg-slate-50 dark:hover:bg-white/[0.02] transition-colors">
                        <td className="px-5 py-2.5 font-sans text-slate-700 dark:text-slate-300">
                          {label as string}
                        </td>
                        <td className="px-4 py-2.5 text-right text-slate-600 dark:text-slate-300">
                          {(fVal as number).toFixed(decimals as number)} {unit as string}
                        </td>
                        <td className="px-4 py-2.5 text-right text-slate-900 dark:text-slate-100 font-medium">
                          {(aVal as number).toFixed(decimals as number)} {unit as string}
                        </td>
                        <td className="px-5 py-2.5 text-right text-slate-500 dark:text-slate-400">
                          {diff > 0 ? '+' : ''}
                          {diff.toFixed(decimals as number)} {unit as string}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Charts */}
          <div className="grid lg:grid-cols-3 gap-4">
            <section className="ss-panel p-4 space-y-2">
              <h4 className="text-[13px] font-semibold text-slate-900 dark:text-slate-100">
                Grouped Metric Comparison
              </h4>
              <ResponsiveContainer width="100%" height={225}>
                <BarChart data={barComparisonData} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
                  {showGridOnCharts && <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.14)" vertical={false} />}
                  <XAxis dataKey="metric" tick={{ fontSize: 10, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#94A3B8' }} width={36} axisLine={false} tickLine={false} />
                  <Tooltip content={<ChartTooltip />} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="Fixed" name="Fixed Timer" fill="#64748B" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                  <Bar dataKey="AI" name="Q-Learning AI" fill="#14B8A6" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </section>

            <section className="ss-panel p-4 space-y-2">
              <h4 className="text-[13px] font-semibold text-slate-900 dark:text-slate-100">
                Avg Waiting Time Over Time (Seed {firstEp?.seed})
              </h4>
              <ResponsiveContainer width="100%" height={225}>
                <LineChart data={timeSeriesChartData} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
                  {showGridOnCharts && <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.14)" vertical={false} />}
                  <XAxis dataKey="time" tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#94A3B8' }} width={36} axisLine={false} tickLine={false} />
                  <Tooltip content={<ChartTooltip labelFormatter={(l) => `t = ${l}s`} valueFormatter={(v) => `${v.toFixed(2)}s`} />} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Line type="monotone" dataKey="fixedWait" name="Fixed Timer" stroke="#94A3B8" dot={false} activeDot={{ r: 3.5 }} strokeWidth={1.7} isAnimationActive={false} />
                  <Line type="monotone" dataKey="aiWait" name="Q-Learning AI" stroke="#14B8A6" dot={false} activeDot={{ r: 4 }} strokeWidth={2.2} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </section>

            <section className="ss-panel p-4 space-y-2">
              <h4 className="text-[13px] font-semibold text-slate-900 dark:text-slate-100">
                Total Queue Length Over Time (Seed {firstEp?.seed})
              </h4>
              <ResponsiveContainer width="100%" height={225}>
                <LineChart data={timeSeriesChartData} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
                  {showGridOnCharts && <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.14)" vertical={false} />}
                  <XAxis dataKey="time" tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#94A3B8' }} width={36} axisLine={false} tickLine={false} />
                  <Tooltip content={<ChartTooltip labelFormatter={(l) => `t = ${l}s`} valueFormatter={(v) => `${Math.round(v)} veh`} />} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Line type="monotone" dataKey="fixedQueue" name="Fixed Timer" stroke="#94A3B8" dot={false} activeDot={{ r: 3.5 }} strokeWidth={1.7} isAnimationActive={false} />
                  <Line type="monotone" dataKey="aiQueue" name="Q-Learning AI" stroke="#14B8A6" dot={false} activeDot={{ r: 4 }} strokeWidth={2.2} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </section>
          </div>

          {/* Per-seed breakdown table */}
          {activeResult.episodes.length > 1 && (
            <section className="ss-panel overflow-hidden">
              <div className="px-5 py-3 border-b border-slate-200/80 dark:border-white/[0.07] text-sm font-semibold text-slate-900 dark:text-slate-100">
                Per-Seed Results (Descriptive statistics only — no statistical significance claimed)
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs font-mono tabular-nums">
                  <thead>
                    <tr className="border-b border-slate-200/80 dark:border-white/[0.07] text-[11px] text-slate-500">
                      <th className="px-5 py-2.5 text-left">Seed</th>
                      <th className="px-4 py-2.5 text-right">Fixed Wait (s)</th>
                      <th className="px-4 py-2.5 text-right text-teal-700 dark:text-[#2DD4BF]">AI Wait (s)</th>
                      <th className="px-4 py-2.5 text-right">Improvement</th>
                      <th className="px-4 py-2.5 text-right">Fixed Passed</th>
                      <th className="px-5 py-2.5 text-right">AI Passed</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                    {activeResult.episodes.map((ep) => (
                      <tr key={ep.seed} className="hover:bg-slate-50 dark:hover:bg-white/[0.02] transition-colors">
                        <td className="px-5 py-2 text-left text-slate-900 dark:text-slate-100">{ep.seed}</td>
                        <td className="px-4 py-2 text-right text-slate-600 dark:text-slate-300">{ep.fixed.avgWaitingTime.toFixed(2)}</td>
                        <td className="px-4 py-2 text-right text-slate-900 dark:text-slate-100 font-medium">{ep.ai.avgWaitingTime.toFixed(2)}</td>
                        <td
                          className={`px-4 py-2 text-right font-medium ${
                            ep.improvementPct === null
                              ? 'text-slate-400'
                              : ep.improvementPct > 0
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : ep.improvementPct < 0
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-slate-400'
                          }`}
                        >
                          {ep.improvementPct === null
                            ? 'N/A'
                            : `${ep.improvementPct > 0 ? '+' : ''}${ep.improvementPct.toFixed(1)}%`}
                        </td>
                        <td className="px-4 py-2 text-right text-slate-600 dark:text-slate-300">{ep.fixed.vehiclesPassed}</td>
                        <td className="px-5 py-2 text-right text-slate-900 dark:text-slate-100">{ep.ai.vehiclesPassed}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
