import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  StepForward,
} from 'lucide-react';
import { EmptyState } from '../components/common/EmptyState';
import { InfoTooltip } from '../components/common/InfoTooltip';
import { IntersectionCanvas } from '../components/simulation/IntersectionCanvas';
import { FixedTimerController } from '../engine/fixedTimerController';
import { QLearningAgent } from '../engine/qLearningAgent';
import { PRESET_SCENARIOS } from '../engine/scenarios';
import { getLogicalPhase } from '../engine/signalController';
import { TrafficEnvironment } from '../engine/trafficEnvironment';
import type {
  ControllerMode,
  DecisionSnapshot,
  ModelStatus,
  QTableData,
  RewardConfig,
  ScenarioConfig,
  SimulationEvent,
  SimulationMetrics,
  ThemeMode,
} from '../types/index';

interface LiveSimulationPageProps {
  scenario: ScenarioConfig;
  customScenario: ScenarioConfig;
  onSelectScenario: (scenario: ScenarioConfig) => void;
  controllerMode: ControllerMode;
  onChangeControllerMode: (mode: ControllerMode) => void;
  qTable: QTableData;
  modelStatus: ModelStatus;
  seed: number;
  onChangeSeed: (seed: number) => void;
  duration: number;
  onChangeDuration: (duration: number) => void;
  speed: number;
  onChangeSpeed: (speed: number) => void;
  theme: ThemeMode;
  rewardConfig: RewardConfig;
  onMetricsUpdate: (metrics: SimulationMetrics, snapshot: DecisionSnapshot | null) => void;
  onRunningChange: (running: boolean) => void;
  onExplainCurrentDecision: (snapshot: DecisionSnapshot) => void;
  onGoToTraining: () => void;
}

export function LiveSimulationPage({
  scenario,
  customScenario,
  onSelectScenario,
  controllerMode,
  onChangeControllerMode,
  qTable,
  modelStatus,
  seed,
  onChangeSeed,
  duration,
  onChangeDuration,
  speed,
  onChangeSpeed,
  theme,
  rewardConfig,
  onMetricsUpdate,
  onRunningChange,
  onExplainCurrentDecision,
  onGoToTraining,
}: LiveSimulationPageProps) {
  const envRef = useRef<TrafficEnvironment>(
    new TrafficEnvironment({ scenario, seed, duration, rewardConfig, modelStatus })
  );
  const controllerRef = useRef<FixedTimerController | QLearningAgent>(
    controllerMode === 'qlearning'
      ? new QLearningAgent({ qTable, epsilon: 0, frozen: true, seed })
      : new FixedTimerController(scenario.timing.fixedGreenDuration)
  );
  const stageContainerRef = useRef<HTMLDivElement | null>(null);

  const [running, setRunning] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [metrics, setMetrics] = useState<SimulationMetrics>(() => envRef.current.getMetrics());
  const [events, setEvents] = useState<SimulationEvent[]>([]);
  const [signalState, setSignalState] = useState(envRef.current.signal.state);
  const [timeInState, setTimeInState] = useState(0);
  const [stateKey, setStateKey] = useState(envRef.current.currentStateKey);
  const [lastDecision, setLastDecision] = useState(envRef.current.lastDecision);
  const [resetNotice, setResetNotice] = useState<string | null>(null);

  const speedRef = useRef(speed);
  speedRef.current = speed;
  const runningRef = useRef(running);
  runningRef.current = running;

  const rebuildEnvironment = (
    nextScenario: ScenarioConfig,
    nextMode: ControllerMode,
    nextSeed: number,
    nextDuration: number,
    notice?: string
  ) => {
    setRunning(false);
    onRunningChange(false);
    controllerRef.current =
      nextMode === 'qlearning'
        ? new QLearningAgent({ qTable, epsilon: 0, frozen: true, seed: nextSeed + 7919 })
        : new FixedTimerController(nextScenario.timing.fixedGreenDuration);
    envRef.current = new TrafficEnvironment({
      scenario: nextScenario,
      seed: nextSeed,
      duration: nextDuration,
      rewardConfig,
      recordEvents: true,
      recordSeries: true,
      modelStatus,
    });
    syncUiState();
    if (notice) {
      setResetNotice(notice);
    }
  };

  const syncUiState = () => {
    const env = envRef.current;
    const m = env.getMetrics();
    setMetrics(m);
    setEvents([...env.events].reverse().slice(0, 40));
    setSignalState(env.signal.state);
    setTimeInState(env.signal.timeInState);
    setStateKey(env.currentStateKey);
    setLastDecision(env.lastDecision);
    const snap = env.lastSnapshot
      ? { ...env.lastSnapshot, modelStatus }
      : null;
    onMetricsUpdate(m, snap);
  };

  // Update controller Q-table and modelStatus if user trains/loads a model while on another page
  useEffect(() => {
    envRef.current.setModelStatus(modelStatus);
    if (controllerMode === 'qlearning' && controllerRef.current.mode === 'qlearning') {
      controllerRef.current = new QLearningAgent({
        qTable,
        epsilon: 0,
        frozen: true,
        seed: seed + 7919,
      });
    }
  }, [qTable, controllerMode, seed, modelStatus]);

  // Fixed-timestep simulation loop decoupled from React render frequency
  useEffect(() => {
    let rafId = 0;
    let lastFrame = performance.now();
    let uiAccum = 0;

    const tick = (now: number) => {
      const realDt = Math.min(0.1, (now - lastFrame) / 1000);
      lastFrame = now;

      if (runningRef.current && !envRef.current.isComplete) {
        const simDt = realDt * speedRef.current;
        envRef.current.step(simDt, controllerRef.current);

        if (envRef.current.isComplete) {
          setRunning(false);
          onRunningChange(false);
          syncUiState();
        } else {
          uiAccum += realDt;
          if (uiAccum >= 0.1) {
            uiAccum = 0;
            syncUiState();
          }
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [modelStatus]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
    };
  }, []);

  useEffect(() => {
    return () => {
      onRunningChange(false);
    };
  }, []);

  const handleToggleRun = () => {
    if (envRef.current.isComplete) {
      rebuildEnvironment(scenario, controllerMode, seed, duration);
      setRunning(true);
      onRunningChange(true);
      return;
    }
    const next = !running;
    setRunning(next);
    onRunningChange(next);
    setResetNotice(null);
  };

  const handleRestart = () => {
    rebuildEnvironment(scenario, controllerMode, seed, duration, 'Simulation restarted from t = 0.0s.');
  };

  const handleStep = () => {
    if (running || envRef.current.isComplete) return;
    envRef.current.step(1, controllerRef.current);
    syncUiState();
  };

  const handleResetStats = () => {
    envRef.current.resetStatistics();
    syncUiState();
    setResetNotice('Accumulated statistics reset for current vehicles.');
  };

  const handleControllerSwitch = (nextMode: ControllerMode) => {
    if (nextMode === controllerMode) return;
    onChangeControllerMode(nextMode);
    rebuildEnvironment(
      scenario,
      nextMode,
      seed,
      duration,
      `Switched to ${nextMode === 'qlearning' ? 'Q-Learning AI (frozen, ε=0)' : 'Fixed Timer'} — simulation reset to keep metrics isolated.`
    );
  };

  const handleScenarioChange = (id: string) => {
    const next =
      id === 'custom'
        ? customScenario
        : PRESET_SCENARIOS.find((s) => s.id === id) ?? PRESET_SCENARIOS[0];
    onSelectScenario(next);
    rebuildEnvironment(
      next,
      controllerMode,
      seed,
      duration,
      `Loaded "${next.name}" — simulation reset to keep results unmixed.`
    );
  };

  const handleFullscreen = () => {
    const el = stageContainerRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      el.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const activePhase = getLogicalPhase(signalState);
  const phaseDisplay =
    signalState === 'NS_GREEN'
      ? 'North–South Green'
      : signalState === 'NS_YELLOW'
        ? 'North–South Yellow'
        : signalState === 'ALL_RED_TO_EW'
          ? 'All-Red Clearance (→ EW)'
          : signalState === 'EW_GREEN'
            ? 'East–West Green'
            : signalState === 'EW_YELLOW'
              ? 'East–West Yellow'
              : 'All-Red Clearance (→ NS)';

  const signalBadgeColor = signalState.includes('GREEN')
    ? 'text-emerald-600 dark:text-emerald-400'
    : signalState.includes('YELLOW')
      ? 'text-amber-600 dark:text-amber-400'
      : 'text-red-600 dark:text-red-400';

  const allScenarios = [...PRESET_SCENARIOS, customScenario];
  const isUntrainedAi = controllerMode === 'qlearning' && modelStatus === 'untrained';
  const qValues = lastDecision?.qValues;

  return (
    <div
      className="space-y-5 ss-animate-in"
      data-sim-state={running ? 'running' : envRef.current.isComplete ? 'complete' : 'paused'}
    >
      {/* Top Control Toolbar */}
      <section className="ss-panel p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Playback controls */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleToggleRun}
              className="ss-btn-primary inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg whitespace-nowrap"
            >
              {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
              {running
                ? 'Pause'
                : envRef.current.isComplete
                  ? 'Run Again'
                  : metrics.simTime > 0
                    ? 'Resume'
                    : 'Start'}
            </button>
            <button
              type="button"
              onClick={handleStep}
              disabled={running || envRef.current.isComplete}
              className="ss-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium rounded-lg disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
            >
              <StepForward className="w-4 h-4" />
              Step +1s
            </button>
            <button
              type="button"
              onClick={handleRestart}
              className="ss-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium rounded-lg whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              Restart
            </button>
            <button
              type="button"
              onClick={handleResetStats}
              className="px-3 py-2 text-xs font-medium rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/[0.05] transition-colors whitespace-nowrap"
            >
              Reset Stats
            </button>
          </div>

          {/* Controller segmented toggle & speed */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div
              className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-[#0B131F] border border-slate-200 dark:border-white/[0.09]"
              role="group"
              aria-label="Controller mode"
            >
              <button
                type="button"
                onClick={() => handleControllerSwitch('fixed')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  controllerMode === 'fixed'
                    ? 'bg-white dark:bg-[#1A293B] text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Fixed Timer
              </button>
              <button
                type="button"
                onClick={() => handleControllerSwitch('qlearning')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  controllerMode === 'qlearning'
                    ? 'bg-white dark:bg-[#1A293B] text-teal-700 dark:text-[#2DD4BF] shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Q-Learning AI
              </button>
            </div>

            <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-[#0B131F] border border-slate-200 dark:border-white/[0.09]">
              {[0.5, 1, 2, 4].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => onChangeSpeed(s)}
                  aria-label={`Simulation speed ${s}x`}
                  className={`px-2.5 py-1.5 text-xs font-mono font-medium rounded-md transition-colors whitespace-nowrap ${
                    speed === s
                      ? 'bg-white dark:bg-[#1A293B] text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {s}×
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Configuration row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-4 gap-3 pt-3 border-t border-slate-100 dark:border-white/[0.06]">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Traffic Scenario
            </span>
            <select
              value={scenario.id}
              onChange={(e) => handleScenarioChange(e.target.value)}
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
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Random Seed
            </span>
            <input
              type="number"
              value={seed}
              onChange={(e) => {
                const next = Number(e.target.value);
                if (Number.isFinite(next)) {
                  onChangeSeed(Math.floor(next));
                  rebuildEnvironment(scenario, controllerMode, Math.floor(next), duration, `Seed changed to ${Math.floor(next)} — simulation reset.`);
                }
              }}
              className="ss-input w-full font-mono tabular-nums px-3 py-2 text-sm"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Duration (sim sec)
            </span>
            <input
              type="number"
              min={30}
              max={1800}
              step={30}
              value={duration}
              onChange={(e) => {
                const next = Math.max(30, Math.min(1800, Math.floor(Number(e.target.value) || 300)));
                onChangeDuration(next);
                rebuildEnvironment(scenario, controllerMode, seed, next, `Duration set to ${next}s — simulation reset.`);
              }}
              className="ss-input w-full font-mono tabular-nums px-3 py-2 text-sm"
            />
          </label>

          <div className="flex items-end">
            <button
              type="button"
              onClick={handleFullscreen}
              className="ss-btn-secondary w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-sm font-medium rounded-lg whitespace-nowrap"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              {isFullscreen ? 'Exit Fullscreen' : 'Fullscreen Canvas'}
            </button>
          </div>
        </div>

        {resetNotice && (
          <div className="ss-subpanel text-xs text-slate-600 dark:text-slate-300 px-3.5 py-2">
            {resetNotice}
          </div>
        )}

        {isUntrainedAi && (
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs bg-amber-500/10 border border-amber-500/25 text-amber-800 dark:text-amber-300 px-3.5 py-2.5 rounded-lg">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>
                The Q-Table is currently untrained (all Q-values are 0.000). Inference will break ties deterministically until trained.
              </span>
            </div>
            <button
              type="button"
              onClick={onGoToTraining}
              className="font-semibold underline hover:no-underline whitespace-nowrap"
            >
              Train model now
            </button>
          </div>
        )}
      </section>

      {/* Two-zone Interactive Stage + Live Readout */}
      <div className="grid xl:grid-cols-12 gap-5 items-start">
        <div ref={stageContainerRef} className="xl:col-span-7 space-y-2.5 bg-[#F5F7FA] dark:bg-[#070D16]">
          <div className={isFullscreen ? 'w-full h-full flex items-center justify-center' : 'w-full max-w-[560px] mx-auto'}>
            <IntersectionCanvas
              envRef={envRef}
              theme={theme}
              label={`${scenario.shortLabel} · ${controllerMode === 'qlearning' ? 'Q-Learning AI' : 'Fixed Timer'}`}
              testId="live-intersection-canvas"
            />
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 px-1 leading-relaxed text-center xl:text-left">
            Simplified 2-phase model: straight-moving vehicles only. North–South and East–West opposing lanes move together and are never green simultaneously. Min green {scenario.timing.minGreen}s · Max green {scenario.timing.maxGreen}s · Yellow {scenario.timing.yellowDuration}s · All-red {scenario.timing.allRedDuration}s.
            {scenario.emergencyMode && ' Emergency priority rule-based extension is active for this scenario.'}
          </p>
        </div>

        {/* Right live telemetry & decision panel */}
        <div className="xl:col-span-5 space-y-4">
          {/* Signal & Time */}
          <section className="ss-panel p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Signal State
                </div>
                <div className={`text-lg font-semibold tracking-tight mt-0.5 ${signalBadgeColor}`}>
                  {phaseDisplay}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Axis: {activePhase === 'NS' ? 'North–South' : 'East–West'} · Elapsed:{' '}
                  <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                    {timeInState.toFixed(1)}s
                  </span>
                </div>
              </div>
              <div className="text-right">
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Sim Time
                </div>
                <div className="font-mono tabular-nums text-lg font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                  {metrics.simTime.toFixed(1)}s
                </div>
                <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  of {duration}s
                </div>
              </div>
            </div>

            {/* Progress bar */}
            <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-white/[0.08] overflow-hidden">
              <div
                className="h-full bg-[#14B8A6] transition-all duration-150"
                style={{ width: `${Math.min(100, (metrics.simTime / duration) * 100)}%` }}
              />
            </div>

            {/* Queue lengths by direction with intensity bar */}
            <div className="grid grid-cols-4 gap-2 pt-1">
              {(['N', 'S', 'E', 'W'] as const).map((d) => {
                const count = metrics.queueLengths[d];
                const barPct = Math.min(100, (count / 10) * 100);
                const textTone =
                  count >= 7
                    ? 'text-red-600 dark:text-red-400'
                    : count >= 3
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-slate-900 dark:text-slate-100';
                const barTone =
                  count >= 7
                    ? 'bg-red-500'
                    : count >= 3
                      ? 'bg-amber-400'
                      : 'bg-[#14B8A6]';

                return (
                  <div key={d} className="ss-subpanel px-2.5 py-2.5 text-center space-y-1.5">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">{d} Queue</div>
                    <div className={`font-mono tabular-nums text-lg font-semibold leading-none ${textTone}`}>
                      {count}
                    </div>
                    <div className="h-1 w-full rounded-full bg-slate-200 dark:bg-white/[0.08] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-150 ${barTone}`}
                        style={{ width: `${barPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Key live metrics */}
            <div className="grid grid-cols-2 gap-x-4 gap-y-3.5 pt-3 border-t border-slate-100 dark:border-white/[0.06] text-sm">
              <StatRow
                label="Vehicles Passed"
                value={metrics.vehiclesPassed.toString()}
                tooltip="Vehicles that have completed crossing and exited the corridor."
              />
              <StatRow
                label="Currently Waiting"
                value={metrics.currentWaitingVehicles.toString()}
                tooltip="Active vehicles stopped or below waiting speed threshold behind the stop line."
              />
              <StatRow
                label="Avg Wait (Completed)"
                value={`${metrics.avgWaitingTime.toFixed(2)}s`}
                tooltip="Mean accumulated waiting time across exited vehicles only (simulated seconds)."
              />
              <StatRow
                label="Total Wait Time"
                value={`${metrics.totalAccumulatedWaitTime.toFixed(1)}s`}
                tooltip="Sum of waiting time across both completed and currently active vehicles."
              />
              <StatRow
                label="Current Reward"
                value={metrics.currentReward.toFixed(0)}
                tooltip="Core RL reward at the latest decision step: −(number of waiting vehicles)."
              />
              <StatRow
                label="Cumulative Reward"
                value={metrics.cumulativeReward.toFixed(0)}
                tooltip="Sum of decision-step rewards accumulated in this simulation run."
              />
            </div>
          </section>

          {/* Controller Decision Snapshot */}
          <section className="ss-panel p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Controller Decision
              </div>
              {envRef.current.lastSnapshot && (
                <button
                  type="button"
                  onClick={() => {
                    if (envRef.current.lastSnapshot) {
                      onExplainCurrentDecision({
                        ...envRef.current.lastSnapshot,
                        modelStatus,
                      });
                    }
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-violet-700 dark:text-[#A78BFA] hover:underline whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Explain with Gemini
                </button>
              )}
            </div>
            <div className="ss-subpanel px-3 py-2 font-mono text-[11px] text-slate-600 dark:text-slate-300 break-all">
              State: {stateKey}
            </div>
            <div className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
              {lastDecision
                ? lastDecision.reason
                : 'Press Start or Step +1s to observe controller decisions.'}
            </div>

            {qValues && (
              <div className="grid grid-cols-2 gap-2.5 pt-1">
                {(['KEEP', 'SWITCH'] as const).map((act) => {
                  const isBest =
                    act === 'KEEP'
                      ? qValues.KEEP >= qValues.SWITCH
                      : qValues.SWITCH > qValues.KEEP;
                  return (
                    <div
                      key={act}
                      className={`rounded-lg border px-3 py-2 ${
                        isBest
                          ? 'border-teal-500/35 bg-teal-500/[0.08]'
                          : 'border-slate-200 dark:border-white/[0.07] bg-slate-50 dark:bg-white/[0.02]'
                      }`}
                    >
                      <div className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400">
                        Q({act})
                      </div>
                      <div
                        className={`font-mono tabular-nums text-xs font-semibold mt-0.5 ${
                          isBest
                            ? 'text-teal-700 dark:text-[#2DD4BF]'
                            : 'text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {qValues[act].toFixed(3)}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {lastDecision?.overrideApplied && lastDecision.overrideReason && (
              <div className="text-xs text-amber-800 dark:text-amber-300 bg-amber-500/10 border border-amber-500/20 px-3 py-2 rounded-lg">
                Safety override: {lastDecision.overrideReason}
              </div>
            )}
          </section>

          {/* Bounded Decision Feed */}
          <section className="ss-panel overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200/80 dark:border-white/[0.07] flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Decision & Event Feed
              </span>
              <span className="text-[11px] font-mono tabular-nums text-slate-500">
                {events.length} shown
              </span>
            </div>
            <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-white/[0.05]">
              {events.length === 0 ? (
                <EmptyState
                  compact
                  icon={Activity}
                  title="No events logged yet"
                  description="Start the simulation to stream signal transitions and controller decisions."
                />
              ) : (
                events.map((ev) => (
                  <div key={ev.id} className="px-4 py-2 text-xs flex items-start gap-2.5">
                    <span className="font-mono tabular-nums text-slate-400 shrink-0 w-12">
                      {ev.time.toFixed(1)}s
                    </span>
                    <span
                      className={`leading-snug ${
                        ev.type === 'emergency'
                          ? 'text-red-600 dark:text-red-400 font-medium'
                          : ev.type === 'override'
                            ? 'text-amber-700 dark:text-amber-300'
                            : ev.type === 'decision'
                              ? 'text-teal-700 dark:text-[#2DD4BF]'
                              : ev.type === 'signal'
                                ? 'text-sky-600 dark:text-sky-400'
                                : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {ev.message}
                    </span>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

function StatRow({
  label,
  value,
  tooltip,
}: {
  label: string;
  value: string;
  tooltip: string;
}) {
  return (
    <div>
      <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center">
        <span>{label}</span>
        <InfoTooltip label={`Define ${label}`} content={tooltip} />
      </div>
      <div className="font-mono tabular-nums text-[15px] font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
        {value}
      </div>
    </div>
  );
}
