import { useMemo, useRef, useState } from 'react';
import {
  Activity,
  Download,
  FolderOpen,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Save,
  Search,
  Square,
  Upload,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ChartTooltip } from '../components/common/ChartTooltip';
import { EmptyState } from '../components/common/EmptyState';
import {
  validateHyperparameters,
  validateImportedQTable,
} from '../engine/qLearningAgent';
import { PRESET_SCENARIOS } from '../engine/scenarios';
import {
  TOTAL_DISCRETE_STATES,
  decodeState,
  describeStateEntry,
  getAllStateKeys,
} from '../engine/stateEncoder';
import { downloadJsonFile } from '../services/exportUtils';
import type {
  Hyperparameters,
  ModelStatus,
  QTableData,
  ScenarioConfig,
  TrainingEpisodeRecord,
} from '../types/index';

interface TrainingLabPageProps {
  scenario: ScenarioConfig;
  customScenario: ScenarioConfig;
  onSelectScenario: (s: ScenarioConfig) => void;
  hyperparameters: Hyperparameters;
  onChangeHyperparameters: (hp: Hyperparameters) => void;
  movingAvgWindow: number;
  showGridOnCharts: boolean;
  qTable: QTableData;
  history: TrainingEpisodeRecord[];
  modelStatus: ModelStatus;
  currentEpisode: number;
  currentEpsilon: number;
  exploredStates: number;
  explorationTotal: number;
  exploitationTotal: number;
  elapsedMs: number;
  onStartTraining: (scenario: ScenarioConfig, hp: Hyperparameters) => void;
  onPauseTraining: () => void;
  onResumeTraining: () => void;
  onStopTraining: () => void;
  onResetModel: () => void;
  onSaveModel: () => boolean;
  onLoadSavedModel: () => boolean;
  onImportQTable: (qTable: QTableData, sourceName: string) => void;
}

export function TrainingLabPage({
  scenario,
  customScenario,
  onSelectScenario,
  hyperparameters,
  onChangeHyperparameters,
  movingAvgWindow,
  showGridOnCharts,
  qTable,
  history,
  modelStatus,
  currentEpisode,
  currentEpsilon,
  exploredStates,
  explorationTotal,
  exploitationTotal,
  elapsedMs,
  onStartTraining,
  onPauseTraining,
  onResumeTraining,
  onStopTraining,
  onResetModel,
  onSaveModel,
  onLoadSavedModel,
  onImportQTable,
}: TrainingLabPageProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);

  // Q-Table explorer filters
  const [searchQuery, setSearchQuery] = useState('');
  const [filterPhase, setFilterPhase] = useState<'ALL' | 'NS' | 'EW'>('ALL');
  const [filterN, setFilterN] = useState<'ALL' | 'LOW' | 'MEDIUM' | 'HIGH'>('ALL');
  const [filterS, setFilterS] = useState<'ALL' | 'LOW' | 'MEDIUM' | 'HIGH'>('ALL');
  const [filterE, setFilterE] = useState<'ALL' | 'LOW' | 'MEDIUM' | 'HIGH'>('ALL');
  const [filterW, setFilterW] = useState<'ALL' | 'LOW' | 'MEDIUM' | 'HIGH'>('ALL');
  const [visitedOnly, setVisitedOnly] = useState(false);
  const [selectedStateKey, setSelectedStateKey] = useState<string>('N:LOW|S:LOW|E:HIGH|W:MEDIUM|P:NS');

  const hpErrors = useMemo(() => validateHyperparameters(hyperparameters), [hyperparameters]);
  const allScenarios = [...PRESET_SCENARIOS, customScenario];
  const latestRecord = history[history.length - 1] ?? null;

  const isRunning = modelStatus === 'training';
  const isPaused = modelStatus === 'paused';
  const progressPct =
    hyperparameters.episodes > 0
      ? Math.min(100, (currentEpisode / hyperparameters.episodes) * 100)
      : 0;

  const statusText =
    modelStatus === 'training'
      ? 'Training in progress'
      : modelStatus === 'paused'
        ? 'Training paused'
        : modelStatus === 'trained'
          ? 'Trained model active'
          : modelStatus === 'loaded'
            ? 'Loaded from saved model'
            : 'Untrained';

  const statusColor =
    modelStatus === 'training'
      ? 'text-teal-700 dark:text-[#2DD4BF]'
      : modelStatus === 'paused'
        ? 'text-amber-700 dark:text-amber-400'
        : modelStatus === 'trained' || modelStatus === 'loaded'
          ? 'text-emerald-700 dark:text-emerald-400'
          : 'text-slate-500 dark:text-slate-400';

  const handleStart = () => {
    setFeedback(null);
    if (hpErrors.length > 0) {
      setFeedback({ type: 'error', text: hpErrors[0] });
      return;
    }
    onStartTraining(scenario, hyperparameters);
  };

  const handleSave = () => {
    const ok = onSaveModel();
    setFeedback(
      ok
        ? { type: 'ok', text: 'Current Q-Table and training history saved to browser storage.' }
        : { type: 'error', text: 'Could not save model to browser storage (storage unavailable or quota exceeded).' }
    );
  };

  const handleLoad = () => {
    const ok = onLoadSavedModel();
    setFeedback(
      ok
        ? { type: 'ok', text: 'Saved Q-Table loaded successfully.' }
        : { type: 'error', text: 'No saved model found in browser storage.' }
    );
  };

  const handleExport = () => {
    downloadJsonFile(`smartsignal-qtable-${scenario.id}.json`, {
      exportedAt: new Date().toISOString(),
      scenarioId: scenario.id,
      scenarioName: scenario.name,
      hyperparameters,
      episodesCompleted: currentEpisode,
      exploredStates,
      qTable,
    });
    setFeedback({ type: 'ok', text: 'Exported Q-Table as JSON.' });
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = validateImportedQTable(parsed);
      if (!res.valid || !res.qTable) {
        setFeedback({ type: 'error', text: res.error || 'Invalid Q-Table JSON file.' });
        return;
      }
      onImportQTable(res.qTable, file.name);
      setFeedback({ type: 'ok', text: `Imported valid Q-Table from ${file.name}.` });
    } catch {
      setFeedback({ type: 'error', text: 'Could not parse JSON file. Ensure it is valid JSON.' });
    }
  };

  const filteredStates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return getAllStateKeys()
      .filter((key) => {
        if (q && !key.toLowerCase().includes(q)) return false;
        const d = decodeState(key);
        if (!d) return false;
        if (filterPhase !== 'ALL' && d.P !== filterPhase) return false;
        if (filterN !== 'ALL' && d.N !== filterN) return false;
        if (filterS !== 'ALL' && d.S !== filterS) return false;
        if (filterE !== 'ALL' && d.E !== filterE) return false;
        if (filterW !== 'ALL' && d.W !== filterW) return false;
        return true;
      })
      .map((key) => {
        const entry = qTable[key] ?? { KEEP: 0, SWITCH: 0, visits: 0, keepVisits: 0, switchVisits: 0 };
        const preferred =
          entry.visits === 0
            ? 'Unvisited'
            : Math.abs(entry.KEEP - entry.SWITCH) < 1e-9
              ? 'Tie'
              : entry.KEEP > entry.SWITCH
                ? 'KEEP'
                : 'SWITCH';
        return { key, ...entry, preferred };
      })
      .filter((row) => (!visitedOnly ? true : row.visits > 0))
      .sort((a, b) => b.visits - a.visits);
  }, [qTable, searchQuery, filterPhase, filterN, filterS, filterE, filterW, visitedOnly]);

  const selectedEntry = qTable[selectedStateKey] ?? {
    KEEP: 0,
    SWITCH: 0,
    visits: 0,
    keepVisits: 0,
    switchVisits: 0,
  };

  const totalActions = explorationTotal + exploitationTotal;
  const exploreShare = totalActions > 0 ? (explorationTotal / totalActions) * 100 : 0;

  return (
    <div className="space-y-6 ss-animate-in">
      {/* Header + Model Status */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            AI Training Lab
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Train an agent to make better traffic signal decisions through trial, reward and learning.
          </p>
        </div>
        <div className="flex items-center gap-2 text-sm">
          {isRunning && <Loader2 className="w-4 h-4 animate-spin text-teal-600 dark:text-[#2DD4BF]" />}
          <span className="text-slate-500 dark:text-slate-400">Model Status:</span>
          <span className={`font-semibold ${statusColor}`}>{statusText}</span>
        </div>
      </div>

      {/* Bellman Equation Banner */}
      <div className="ss-panel px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Q-Learning Update Equation · Background Web Worker
          </div>
          <div className="font-mono text-sm sm:text-[15px] font-medium text-teal-700 dark:text-[#2DD4BF] mt-1 tracking-tight">
            Q(s, a) ← Q(s, a) + α [ r + γ · max Q(s′, a′) − Q(s, a) ]
          </div>
        </div>
        <div className="text-xs text-slate-500 dark:text-slate-400 max-w-sm leading-relaxed">
          Terminal transitions omit the γ · max Q(s′, a′) bootstrap term. Reward r = −(waiting vehicles).
        </div>
      </div>

      {/* Hyperparameters & Controls */}
      <div className="grid xl:grid-cols-12 gap-5 items-start">
        <section className="xl:col-span-4 ss-panel p-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Hyperparameter Controls
          </h3>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Traffic Scenario
            </span>
            <select
              value={scenario.id}
              disabled={isRunning || isPaused}
              onChange={(e) => {
                const next =
                  e.target.value === 'custom'
                    ? customScenario
                    : PRESET_SCENARIOS.find((s) => s.id === e.target.value) ?? PRESET_SCENARIOS[0];
                onSelectScenario(next);
              }}
              className="ss-input w-full px-3 py-2 text-sm disabled:opacity-50"
            >
              {allScenarios.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-slate-500">
              Traffic demand profile used for all training episodes.
            </p>
          </label>

          <div className="space-y-3.5">
            <ParamSlider
              label="Learning rate (α)"
              value={hyperparameters.alpha}
              min={0.01}
              max={1}
              step={0.01}
              disabled={isRunning || isPaused}
              help="Controls how strongly the agent updates its previous knowledge."
              onChange={(v) => onChangeHyperparameters({ ...hyperparameters, alpha: v })}
            />
            <ParamSlider
              label="Discount factor (γ)"
              value={hyperparameters.gamma}
              min={0}
              max={1}
              step={0.01}
              disabled={isRunning || isPaused}
              help="Controls how strongly future congestion rewards are weighted."
              onChange={(v) => onChangeHyperparameters({ ...hyperparameters, gamma: v })}
            />
            <ParamSlider
              label="Initial exploration (ε₀)"
              value={hyperparameters.initialEpsilon}
              min={0}
              max={1}
              step={0.01}
              disabled={isRunning || isPaused}
              help="Starting probability of choosing a random action to explore states."
              onChange={(v) => onChangeHyperparameters({ ...hyperparameters, initialEpsilon: v })}
            />
            <ParamSlider
              label="Minimum exploration (ε min)"
              value={hyperparameters.minEpsilon}
              min={0}
              max={1}
              step={0.01}
              disabled={isRunning || isPaused}
              help="Lower floor for exploration rate during long training runs."
              onChange={(v) => onChangeHyperparameters({ ...hyperparameters, minEpsilon: v })}
            />
            <ParamNumber
              label="Epsilon decay (per episode)"
              value={hyperparameters.epsilonDecay}
              min={0.5}
              max={1}
              step={0.001}
              disabled={isRunning || isPaused}
              help="Multiplier applied to ε after each completed episode."
              onChange={(v) => onChangeHyperparameters({ ...hyperparameters, epsilonDecay: v })}
            />
            <div className="grid grid-cols-2 gap-3">
              <ParamNumber
                label="Episodes"
                value={hyperparameters.episodes}
                min={1}
                max={5000}
                step={10}
                disabled={isRunning || isPaused}
                help="Total training runs."
                onChange={(v) =>
                  onChangeHyperparameters({ ...hyperparameters, episodes: Math.round(v) })
                }
              />
              <ParamNumber
                label="Duration (s)"
                value={hyperparameters.episodeDuration}
                min={30}
                max={1800}
                step={30}
                disabled={isRunning || isPaused}
                help="Sim seconds per episode."
                onChange={(v) =>
                  onChangeHyperparameters({ ...hyperparameters, episodeDuration: Math.round(v) })
                }
              />
            </div>
            <ParamNumber
              label="Random seed"
              value={hyperparameters.seed}
              min={1}
              max={999999}
              step={1}
              disabled={isRunning || isPaused}
              help="Ensures repeatable arrival schedules and exploration."
              onChange={(v) =>
                onChangeHyperparameters({ ...hyperparameters, seed: Math.round(v) })
              }
            />
          </div>

          {hpErrors.length > 0 && (
            <div className="rounded-lg bg-red-500/10 border border-red-500/25 p-3 text-xs text-red-700 dark:text-red-300 space-y-1">
              {hpErrors.map((err) => (
                <div key={err}>{err}</div>
              ))}
            </div>
          )}

          {/* Primary Training Controls */}
          <div className="space-y-2 pt-3 border-t border-slate-100 dark:border-white/[0.06]">
            {!isRunning && !isPaused && (
              <button
                type="button"
                onClick={handleStart}
                className="ss-btn-primary w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg"
              >
                <Play className="w-4 h-4 fill-current" />
                Start Training
              </button>
            )}
            {isRunning && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onPauseTraining}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-sm font-semibold rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors"
                >
                  <Pause className="w-4 h-4" />
                  Pause
                </button>
                <button
                  type="button"
                  onClick={onStopTraining}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-sm font-semibold rounded-lg bg-red-600 text-white hover:bg-red-500 transition-colors"
                >
                  <Square className="w-4 h-4" />
                  Stop
                </button>
              </div>
            )}
            {isPaused && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onResumeTraining}
                  className="ss-btn-primary inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-sm font-semibold rounded-lg"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Resume
                </button>
                <button
                  type="button"
                  onClick={onStopTraining}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-sm font-semibold rounded-lg bg-red-600 text-white hover:bg-red-500 transition-colors"
                >
                  <Square className="w-4 h-4" />
                  Stop
                </button>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleSave}
                disabled={isRunning}
                className="ss-btn-secondary inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg disabled:opacity-40"
              >
                <Save className="w-3.5 h-3.5" />
                Save Model
              </button>
              <button
                type="button"
                onClick={handleLoad}
                disabled={isRunning}
                className="ss-btn-secondary inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg disabled:opacity-40"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                Load Saved
              </button>
              <button
                type="button"
                onClick={handleExport}
                disabled={isRunning}
                className="ss-btn-secondary inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg disabled:opacity-40"
              >
                <Download className="w-3.5 h-3.5" />
                Export JSON
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isRunning}
                className="ss-btn-secondary inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg disabled:opacity-40"
              >
                <Upload className="w-3.5 h-3.5" />
                Import JSON
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleImportFile}
                className="hidden"
              />
            </div>

            <button
              type="button"
              onClick={() => {
                onResetModel();
                setFeedback({ type: 'ok', text: 'Q-Table reset to all zeros.' });
              }}
              disabled={isRunning}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/[0.05] disabled:opacity-40 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Model
            </button>
          </div>

          {feedback && (
            <div
              className={`text-xs px-3 py-2 rounded-lg border ${
                feedback.type === 'ok'
                  ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                  : 'bg-red-500/10 border-red-500/20 text-red-700 dark:text-red-300'
              }`}
            >
              {feedback.text}
            </div>
          )}
        </section>

        {/* Live Training Metrics & Charts */}
        <div className="xl:col-span-8 space-y-5">
          <section className="ss-panel p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Training Progress
              </div>
              <div className="font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
                Episode {currentEpisode} / {hyperparameters.episodes} · {progressPct.toFixed(0)}% ·{' '}
                {(elapsedMs / 1000).toFixed(1)}s wall time
              </div>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-white/[0.08] overflow-hidden">
              <div
                className="h-full bg-[#14B8A6] transition-all duration-150"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
              <MiniMetric label="Current ε" value={currentEpsilon.toFixed(3)} />
              <MiniMetric
                label="Episode Reward"
                value={latestRecord ? latestRecord.episodeReward.toFixed(0) : '—'}
              />
              <MiniMetric
                label={`Avg Reward (${movingAvgWindow})`}
                value={latestRecord ? latestRecord.movingAvgReward.toFixed(1) : '—'}
              />
              <MiniMetric
                label="Avg Wait Time"
                value={latestRecord ? `${latestRecord.avgWaitingTime.toFixed(2)}s` : '—'}
              />
              <MiniMetric
                label="Vehicles Passed"
                value={latestRecord ? latestRecord.vehiclesPassed.toString() : '—'}
              />
              <MiniMetric
                label="Explored States"
                value={`${exploredStates} / ${TOTAL_DISCRETE_STATES}`}
              />
              <MiniMetric
                label="Exploration Share"
                value={totalActions > 0 ? `${exploreShare.toFixed(1)}%` : '—'}
              />
              <MiniMetric
                label="Exploit Actions"
                value={exploitationTotal.toLocaleString()}
              />
            </div>
          </section>

          {/* 5 Real Training Charts */}
          <div className="grid md:grid-cols-2 gap-4">
            <ChartCard
              title="Episode Reward & Moving Average"
              subtitle={`Window = ${movingAvgWindow} episodes · Cumulative reward`}
              hasData={history.length > 0}
            >
              <ResponsiveContainer width="100%" height={220}>
                <LineChart data={history} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                  {showGridOnCharts && <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.14)" vertical={false} />}
                  <XAxis dataKey="episode" tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#94A3B8' }} width={46} axisLine={false} tickLine={false} />
                  <Tooltip content={<ChartTooltip labelFormatter={(l) => `Episode ${l}`} />} />
                  <Line type="monotone" dataKey="episodeReward" name="Episode Reward" stroke="#64748B" strokeOpacity={0.5} dot={false} activeDot={{ r: 3 }} strokeWidth={1.3} isAnimationActive={false} />
                  <Line type="monotone" dataKey="movingAvgReward" name="Moving Avg" stroke="#14B8A6" dot={false} activeDot={{ r: 4 }} strokeWidth={2.2} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard
              title="Average Waiting Time per Episode"
              subtitle="Completed vehicles · Simulated seconds"
              hasData={history.length > 0}
            >
              <ResponsiveContainer width="100%" height={220}>
                <LineChart data={history} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                  {showGridOnCharts && <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.14)" vertical={false} />}
                  <XAxis dataKey="episode" tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#94A3B8' }} width={42} axisLine={false} tickLine={false} />
                  <Tooltip content={<ChartTooltip labelFormatter={(l) => `Episode ${l}`} valueFormatter={(v) => `${v.toFixed(2)}s`} />} />
                  <Line type="monotone" dataKey="avgWaitingTime" name="Avg Wait (s)" stroke="#FACC15" dot={false} activeDot={{ r: 4 }} strokeWidth={2} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard
              title="Epsilon (ε) Decay"
              subtitle="Exploration probability per episode"
              hasData={history.length > 0}
            >
              <ResponsiveContainer width="100%" height={200}>
                <LineChart data={history} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                  {showGridOnCharts && <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.14)" vertical={false} />}
                  <XAxis dataKey="episode" tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
                  <YAxis domain={[0, 1]} tick={{ fontSize: 11, fill: '#94A3B8' }} width={38} axisLine={false} tickLine={false} />
                  <Tooltip content={<ChartTooltip labelFormatter={(l) => `Episode ${l}`} valueFormatter={(v) => v.toFixed(3)} />} />
                  <Line type="monotone" dataKey="epsilon" name="Epsilon (ε)" stroke="#A78BFA" dot={false} activeDot={{ r: 4 }} strokeWidth={2} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard
              title="Vehicles Passed per Episode"
              subtitle="Throughput count per completed episode"
              hasData={history.length > 0}
            >
              <ResponsiveContainer width="100%" height={200}>
                <LineChart data={history} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                  {showGridOnCharts && <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.14)" vertical={false} />}
                  <XAxis dataKey="episode" tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#94A3B8' }} width={40} axisLine={false} tickLine={false} />
                  <Tooltip content={<ChartTooltip labelFormatter={(l) => `Episode ${l}`} valueFormatter={(v) => String(Math.round(v))} />} />
                  <Line type="monotone" dataKey="vehiclesPassed" name="Vehicles Passed" stroke="#34D399" dot={false} activeDot={{ r: 4 }} strokeWidth={2} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>

            <div className="md:col-span-2">
              <ChartCard
                title="Explored State Coverage & Exploration vs Exploitation"
                subtitle={`Unique states visited out of ${TOTAL_DISCRETE_STATES} total discrete states`}
                hasData={history.length > 0}
              >
                <div className="space-y-3">
                  <ResponsiveContainer width="100%" height={175}>
                    <LineChart data={history} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                      {showGridOnCharts && <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.14)" vertical={false} />}
                      <XAxis dataKey="episode" tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
                      <YAxis domain={[0, TOTAL_DISCRETE_STATES]} tick={{ fontSize: 11, fill: '#94A3B8' }} width={38} axisLine={false} tickLine={false} />
                      <Tooltip content={<ChartTooltip labelFormatter={(l) => `Episode ${l}`} valueFormatter={(v) => `${Math.round(v)} / ${TOTAL_DISCRETE_STATES}`} />} />
                      <Line type="monotone" dataKey="exploredStates" name="Explored States" stroke="#2DD4BF" dot={false} activeDot={{ r: 4 }} strokeWidth={2} isAnimationActive={false} />
                    </LineChart>
                  </ResponsiveContainer>
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span>Exploration ({explorationTotal.toLocaleString()} actions · {exploreShare.toFixed(1)}%)</span>
                      <span>Exploitation ({exploitationTotal.toLocaleString()} actions · {(100 - exploreShare).toFixed(1)}%)</span>
                    </div>
                    <div className="h-2 w-full rounded-full overflow-hidden flex bg-slate-200 dark:bg-white/[0.07]">
                      <div className="bg-violet-400 h-full transition-all duration-150" style={{ width: `${exploreShare}%` }} />
                      <div className="bg-[#14B8A6] h-full transition-all duration-150" style={{ width: `${totalActions > 0 ? 100 - exploreShare : 0}%` }} />
                    </div>
                  </div>
                </div>
              </ChartCard>
            </div>
          </div>
        </div>
      </div>

      {/* Q-Table Explorer */}
      <section className="ss-panel overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200/80 dark:border-white/[0.07] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-[15px] font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                Q-Table Explorer ({filteredStates.length} / {TOTAL_DISCRETE_STATES} states)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Inspect actual learned Q-values for every discrete queue & phase combination.
              </p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search state key..."
                aria-label="Search Q-Table state key"
                className="ss-input w-full pl-9 pr-3 py-1.5 text-sm"
              />
            </div>
          </div>

          {/* Filter selectors */}
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
            <FilterSelect label="Phase" value={filterPhase} options={['ALL', 'NS', 'EW']} onChange={(v) => setFilterPhase(v as typeof filterPhase)} />
            <FilterSelect label="North" value={filterN} options={['ALL', 'LOW', 'MEDIUM', 'HIGH']} onChange={(v) => setFilterN(v as typeof filterN)} />
            <FilterSelect label="South" value={filterS} options={['ALL', 'LOW', 'MEDIUM', 'HIGH']} onChange={(v) => setFilterS(v as typeof filterS)} />
            <FilterSelect label="East" value={filterE} options={['ALL', 'LOW', 'MEDIUM', 'HIGH']} onChange={(v) => setFilterE(v as typeof filterE)} />
            <FilterSelect label="West" value={filterW} options={['ALL', 'LOW', 'MEDIUM', 'HIGH']} onChange={(v) => setFilterW(v as typeof filterW)} />
            <label className="ss-input flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 h-[34px] px-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={visitedOnly}
                onChange={(e) => setVisitedOnly(e.target.checked)}
                className="accent-[#14B8A6]"
              />
              <span className="whitespace-nowrap">Visited only</span>
            </label>
          </div>

          {/* Selected state deterministic explanation */}
          <div className="ss-subpanel p-3.5 text-xs space-y-1">
            <div className="font-mono font-semibold text-teal-700 dark:text-[#2DD4BF]">
              Selected: {selectedStateKey}
            </div>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              {describeStateEntry(
                selectedStateKey,
                selectedEntry.KEEP,
                selectedEntry.SWITCH,
                selectedEntry.visits
              )}
            </p>
          </div>
        </div>

        <div className="max-h-80 overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-slate-50 dark:bg-[#0B131F] border-b border-slate-200/80 dark:border-white/[0.07] text-[11px] font-medium text-slate-500 dark:text-slate-400">
              <tr>
                <th className="px-5 py-2.5 text-left">State</th>
                <th className="px-4 py-2.5 text-right">Q(KEEP)</th>
                <th className="px-4 py-2.5 text-right">Q(SWITCH)</th>
                <th className="px-4 py-2.5 text-right">Delta</th>
                <th className="px-4 py-2.5 text-left">Preferred Action</th>
                <th className="px-5 py-2.5 text-right">Visits</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
              {filteredStates.map((row) => {
                const delta = row.SWITCH - row.KEEP;
                return (
                  <tr
                    key={row.key}
                    onClick={() => setSelectedStateKey(row.key)}
                    className={`cursor-pointer transition-colors ${
                      row.key === selectedStateKey
                        ? 'bg-teal-500/10'
                        : 'hover:bg-slate-50 dark:hover:bg-white/[0.025]'
                    }`}
                  >
                    <td className="px-5 py-2 font-mono text-xs text-slate-900 dark:text-slate-100">
                      {row.key}
                    </td>
                    <td className="px-4 py-2 text-right font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                      {row.KEEP.toFixed(3)}
                    </td>
                    <td className="px-4 py-2 text-right font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                      {row.SWITCH.toFixed(3)}
                    </td>
                    <td className="px-4 py-2 text-right font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                      {row.visits > 0 ? `${delta >= 0 ? '+' : ''}${delta.toFixed(3)}` : '—'}
                    </td>
                    <td className="px-4 py-2 text-xs font-medium">
                      <span
                        className={
                          row.preferred === 'SWITCH'
                            ? 'text-sky-600 dark:text-sky-400'
                            : row.preferred === 'KEEP'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-400'
                        }
                      >
                        {row.preferred}
                      </span>
                    </td>
                    <td className="px-5 py-2 text-right font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                      {row.visits}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function ParamSlider({
  label,
  value,
  min,
  max,
  step,
  disabled,
  help,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  disabled: boolean;
  help: string;
  onChange: (val: number) => void;
}) {
  return (
    <label className="block space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-slate-700 dark:text-slate-300">{label}</span>
        <span className="font-mono tabular-nums text-teal-700 dark:text-[#2DD4BF] font-medium">
          {value.toFixed(2)}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-[#14B8A6] disabled:opacity-50"
      />
      <p className="text-[11px] text-slate-500">{help}</p>
    </label>
  );
}

function ParamNumber({
  label,
  value,
  min,
  max,
  step,
  disabled,
  help,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  disabled: boolean;
  help: string;
  onChange: (val: number) => void;
}) {
  return (
    <label className="block space-y-1">
      <span className="text-xs font-medium text-slate-700 dark:text-slate-300">{label}</span>
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        className="ss-input w-full font-mono tabular-nums px-3 py-1.5 text-sm disabled:opacity-50"
      />
      <p className="text-[11px] text-slate-500">{help}</p>
    </label>
  );
}

function MiniMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="ss-subpanel px-3 py-2.5">
      <div className="text-[11px] text-slate-500 dark:text-slate-400">{label}</div>
      <div className="font-mono tabular-nums text-[15px] font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
        {value}
      </div>
    </div>
  );
}

function ChartCard({
  title,
  subtitle,
  hasData,
  children,
}: {
  title: string;
  subtitle: string;
  hasData: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className="ss-panel p-4 space-y-2.5">
      <div>
        <h4 className="text-[13px] font-semibold text-slate-900 dark:text-slate-100">{title}</h4>
        <p className="text-[11px] text-slate-500 dark:text-slate-400">{subtitle}</p>
      </div>
      {hasData ? (
        children
      ) : (
        <div className="rounded-lg border border-dashed border-slate-200 dark:border-white/[0.1]">
          <EmptyState
            compact
            icon={Activity}
            title="No training curves yet"
            description="Start training to plot real episode telemetry here."
          />
        </div>
      )}
    </section>
  );
}

function FilterSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: readonly string[];
  onChange: (val: string) => void;
}) {
  return (
    <label className="block space-y-1">
      <span className="text-[11px] text-slate-500 dark:text-slate-400">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="ss-input w-full px-2.5 py-1.5 text-xs"
      >
        {options.map((opt) => (
          <option key={opt} value={opt}>
            {opt}
          </option>
        ))}
      </select>
    </label>
  );
}
