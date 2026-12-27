import {
  Activity,
  ArrowDown,
  ArrowRight,
  BookOpen,
  BrainCircuit,
  GitCompare,
  Sparkles,
  X,
} from 'lucide-react';
import { EmptyState } from '../components/common/EmptyState';
import type {
  ModelStatus,
  PageId,
  PairedComparisonResult,
  SimulationMetrics,
} from '../types/index';

interface OverviewPageProps {
  onNavigate: (page: PageId) => void;
  onOpenExperiment: (exp: PairedComparisonResult) => void;
  experiments: PairedComparisonResult[];
  latestSimMetrics: SimulationMetrics | null;
  modelStatus: ModelStatus;
  episodesCompleted: number;
  exploredStates: number;
  showWelcome: boolean;
  onDismissWelcome: () => void;
  onStartDemoPath: () => void;
}

export function OverviewPage({
  onNavigate,
  onOpenExperiment,
  experiments,
  latestSimMetrics,
  modelStatus,
  episodesCompleted,
  exploredStates,
  showWelcome,
  onDismissWelcome,
  onStartDemoPath,
}: OverviewPageProps) {
  const latestExp = experiments[0] ?? null;

  const avgWaitDisplay = latestExp
    ? `${latestExp.aggregate.aiMeanWait.toFixed(2)}s`
    : latestSimMetrics && latestSimMetrics.vehiclesPassed > 0
      ? `${latestSimMetrics.avgWaitingTime.toFixed(2)}s`
      : '—';

  const vehiclesPassedDisplay = latestExp
    ? Math.round(latestExp.aggregate.aiMeanPassed).toString()
    : latestSimMetrics
      ? latestSimMetrics.vehiclesPassed.toString()
      : '—';

  const rewardDisplay = latestExp
    ? latestExp.aggregate.aiMeanReward.toFixed(0)
    : latestSimMetrics
      ? latestSimMetrics.cumulativeReward.toFixed(0)
      : '—';

  const improvementVal = latestExp?.aggregate.meanImprovementPct ?? null;
  const improvementDisplay =
    improvementVal !== null
      ? `${improvementVal > 0 ? '+' : ''}${improvementVal.toFixed(1)}%`
      : '—';

  const modelBadgeText =
    modelStatus === 'trained'
      ? `Trained (${episodesCompleted} episodes · ${exploredStates}/162 states)`
      : modelStatus === 'loaded'
        ? `Loaded model (${episodesCompleted} episodes · ${exploredStates}/162 states)`
        : 'AI model not trained yet.';

  return (
    <div className="space-y-8 ss-animate-in">
      {/* Dismissible guided introduction */}
      {showWelcome && (
        <div className="rounded-xl border border-teal-500/25 bg-teal-500/[0.06] px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-[13px] font-semibold text-slate-900 dark:text-slate-100">
              Guided experiment path
            </div>
            <p className="text-xs sm:text-[13px] text-slate-600 dark:text-slate-400 leading-relaxed max-w-3xl">
              Select a traffic scenario, train the Q-Learning agent in real episodes, run a fair paired comparison against a fixed timer, and ask the Gemini analyst to interpret the recorded data.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onStartDemoPath}
              className="ss-btn-primary px-3.5 py-2 text-xs font-semibold rounded-lg whitespace-nowrap"
            >
              Open Training Lab
            </button>
            <button
              type="button"
              onClick={onDismissWelcome}
              aria-label="Dismiss guided introduction"
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-200 dark:hover:bg-white/[0.06] transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Hero Section */}
      <section className="ss-panel relative overflow-hidden p-6 sm:p-10">
        {/* Subtle architectural radial sheen in dark mode */}
        <div
          aria-hidden="true"
          className="pointer-events-none hidden dark:block absolute -top-28 -right-24 w-96 h-96 rounded-full bg-teal-500/[0.055] blur-3xl"
        />

        <div className="relative grid lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          <div className="lg:col-span-7 xl:col-span-8 space-y-5">
            <div className="text-xs font-medium text-teal-700 dark:text-[#2DD4BF]">
              SmartSignal AI · Every second counts. Let intelligence take the lead.
            </div>
            <h2 className="text-3xl sm:text-5xl font-bold tracking-[-0.03em] text-slate-900 dark:text-slate-100 leading-[1.08]">
              Traffic signals that learn.
            </h2>
            <p className="text-[15px] sm:text-base text-slate-600 dark:text-slate-400 max-w-2xl leading-relaxed">
              Simulate real traffic demand, train a Q-Learning agent, compare intelligent and traditional signal control, and discover how adaptive decisions can reduce waiting.
            </p>
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('simulation')}
                className="ss-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg whitespace-nowrap"
              >
                <Activity className="w-4 h-4" />
                Launch Simulation
              </button>
              <button
                type="button"
                onClick={() => onNavigate('training')}
                className="ss-btn-secondary inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-lg whitespace-nowrap"
              >
                <BrainCircuit className="w-4 h-4" />
                Explore AI Training
              </button>
              <button
                type="button"
                onClick={() => onNavigate('comparison')}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.05] transition-colors whitespace-nowrap"
              >
                <GitCompare className="w-4 h-4" />
                Compare Controllers
              </button>
            </div>
            <div className="pt-2 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
              <span>{modelBadgeText}</span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
              <button
                type="button"
                onClick={() => onNavigate('how-it-works')}
                className="inline-flex items-center gap-1.5 text-teal-700 dark:text-[#2DD4BF] hover:underline font-medium"
              >
                <BookOpen className="w-3.5 h-3.5" />
                How It Works
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 xl:col-span-4 border-t lg:border-t-0 lg:border-l border-slate-200/80 dark:border-white/[0.08] pt-6 lg:pt-0 lg:pl-8 space-y-3">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400 px-1">
              Quick Actions
            </div>
            <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
              {[
                {
                  label: 'Run live simulation',
                  desc: 'Watch queues and signals update',
                  page: 'simulation' as PageId,
                  icon: Activity,
                  tone: 'text-teal-600 dark:text-[#2DD4BF]',
                },
                {
                  label: 'Train AI agent',
                  desc: 'Update the 162-state Q-Table',
                  page: 'training' as PageId,
                  icon: BrainCircuit,
                  tone: 'text-teal-600 dark:text-[#2DD4BF]',
                },
                {
                  label: 'Compare controllers',
                  desc: 'Identical arrival schedules',
                  page: 'comparison' as PageId,
                  icon: GitCompare,
                  tone: 'text-slate-600 dark:text-slate-300',
                },
                {
                  label: 'Ask AI analyst',
                  desc: 'Gemini explains saved results',
                  page: 'analyst' as PageId,
                  icon: Sparkles,
                  tone: 'text-violet-600 dark:text-[#A78BFA]',
                },
              ].map((action) => {
                const Icon = action.icon;
                return (
                  <button
                    key={action.label}
                    type="button"
                    onClick={() => onNavigate(action.page)}
                    className="w-full flex items-center justify-between gap-3 px-2 py-3 rounded-lg hover:bg-slate-50 dark:hover:bg-white/[0.035] transition-colors text-left group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Icon className={`w-4 h-4 shrink-0 ${action.tone}`} />
                      <div className="min-w-0">
                        <div className="text-[13px] font-medium text-slate-900 dark:text-slate-100 truncate">
                          {action.label}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {action.desc}
                        </div>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 group-hover:text-slate-600 dark:group-hover:text-slate-200 transition-all shrink-0" />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Real Measured Metrics Strip (never fabricated) */}
      <section aria-labelledby="overview-metrics-heading" className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-0.5">
          <h3
            id="overview-metrics-heading"
            className="text-[15px] font-semibold tracking-tight text-slate-900 dark:text-slate-100"
          >
            Latest Measured Metrics
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {latestExp
              ? `From saved experiment: ${latestExp.name}`
              : latestSimMetrics
                ? 'From current live simulation session'
                : 'No simulation or experiment recorded yet'}
          </span>
        </div>

        <div className="ss-panel overflow-hidden grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80 dark:divide-white/[0.07]">
          <MetricCell
            label="Average Waiting Time"
            value={avgWaitDisplay}
            note={
              latestExp
                ? 'AI mean across paired seeds'
                : latestSimMetrics
                  ? latestSimMetrics.vehiclesPassed > 0
                    ? 'Current live simulation (completed)'
                    : 'Waiting for first completed trip'
                  : 'Run a simulation to measure'
            }
          />
          <MetricCell
            label="Vehicles Passed"
            value={vehiclesPassedDisplay}
            note={
              latestExp
                ? 'Completed vehicles (mean)'
                : latestSimMetrics
                  ? `Live session (${latestSimMetrics.simTime.toFixed(0)}s elapsed)`
                  : 'No completed trips yet'
            }
          />
          <MetricCell
            label="Cumulative Reward"
            value={rewardDisplay}
            note="Sum of −waiting vehicles"
          />
          <MetricCell
            label="AI Improvement"
            value={improvementDisplay}
            note={
              latestExp
                ? improvementVal !== null && improvementVal >= 0
                  ? 'Lower wait than Fixed Timer'
                  : improvementVal !== null
                    ? 'Higher wait than Fixed Timer'
                    : 'Undefined (division by zero)'
                : 'Requires paired comparison'
            }
            accent={
              improvementVal === null
                ? 'neutral'
                : improvementVal > 0
                  ? 'positive'
                  : improvementVal < 0
                    ? 'negative'
                    : 'neutral'
            }
          />
        </div>
      </section>

      {/* System Architecture Flow */}
      <section className="ss-panel p-6 sm:p-7 space-y-6">
        <div className="space-y-1">
          <h3 className="text-[15px] font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            System Architecture
          </h3>
          <p className="text-[13px] text-slate-600 dark:text-slate-400">
            Tabular Q-Learning controls traffic signal requests; Gemini operates separately as an explanatory analysis layer.
          </p>
        </div>

        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {/* RL Control Loop */}
          <div className="lg:col-span-8 space-y-3">
            <div className="text-xs font-semibold text-teal-700 dark:text-[#2DD4BF]">
              Core Reinforcement Learning Control Loop
            </div>
            <div className="grid sm:grid-cols-4 gap-2.5 items-stretch">
              <ArchNode step="01" title="Traffic Environment" subtitle="N/S/E/W queues & physics" />
              <ArchNode step="02" title="State Processor" subtitle="162 discrete state keys" />
              <ArchNode step="03" title="Q-Learning Agent" subtitle="↔ Q-Table (KEEP / SWITCH)" highlight="teal" />
              <ArchNode step="04" title="Signal Controller" subtitle="Enforces min/max/yellow" />
            </div>
            <div className="hidden sm:flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400 py-0.5">
              <ArrowDown className="w-3.5 h-3.5 text-teal-600 dark:text-[#2DD4BF]" />
              <span>Feedback cycle repeats every simulated decision interval (1s default)</span>
            </div>
            <div className="grid sm:grid-cols-3 gap-2.5 items-stretch">
              <ArchNode step="05" title="Updated Traffic" subtitle="Positions, speeds, departures" />
              <ArchNode step="06" title="Reward Calculation" subtitle="r = −(waiting vehicles)" />
              <ArchNode step="07" title="Learning Loop" subtitle="Bellman update (training only)" />
            </div>
          </div>

          {/* Separate Gemini Explanatory Layer */}
          <div className="lg:col-span-4 rounded-xl border border-violet-500/25 bg-violet-500/[0.05] p-5 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-violet-700 dark:text-[#A78BFA]">
              <Sparkles className="w-3.5 h-3.5" />
              Separate Explanatory Layer
            </div>
            <div className="font-semibold text-sm text-slate-900 dark:text-slate-100">
              Gemini Traffic Analyst
            </div>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              Consumes structured simulation snapshots and saved paired experiment metrics via a server-side API route to explain decisions, analyze congestion, and draft reports.
            </p>
            <div className="pt-2 border-t border-violet-500/15 text-[11px] text-slate-500 dark:text-slate-400">
              Does not control live signals · Optional for core simulation
            </div>
          </div>
        </div>
      </section>

      {/* Recent Experiments */}
      <section className="ss-panel overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200/80 dark:border-white/[0.07] flex items-center justify-between gap-4">
          <div>
            <h3 className="text-[15px] font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              Recent Saved Experiments
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Stored locally in your browser from paired AI vs Fixed Timer runs.
            </p>
          </div>
          {experiments.length > 0 && (
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="text-xs font-medium text-teal-700 dark:text-[#2DD4BF] hover:underline whitespace-nowrap"
            >
              View all ({experiments.length})
            </button>
          )}
        </div>

        {experiments.length === 0 ? (
          <EmptyState
            icon={GitCompare}
            title="No experiments saved yet"
            description="Run a fair paired comparison to record measured Fixed Timer and Q-Learning results here."
            actionLabel="Run Paired Comparison"
            onAction={() => onNavigate('comparison')}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200/80 dark:border-white/[0.07] text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  <th className="px-6 py-3 text-left">Scenario</th>
                  <th className="px-4 py-3 text-left">Date</th>
                  <th className="px-4 py-3 text-right">AI Wait</th>
                  <th className="px-4 py-3 text-right">Fixed Wait</th>
                  <th className="px-4 py-3 text-right">Improvement</th>
                  <th className="px-6 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                {experiments.slice(0, 5).map((exp) => {
                  const imp = exp.aggregate.meanImprovementPct;
                  return (
                    <tr
                      key={exp.id}
                      className="hover:bg-slate-50 dark:hover:bg-white/[0.025] transition-colors"
                    >
                      <td className="px-6 py-3 font-medium text-slate-900 dark:text-slate-100">
                        <div>{exp.name}</div>
                        <div className="text-xs font-normal text-slate-500 dark:text-slate-400">
                          {exp.scenario.name} · {exp.seeds.length} seed{exp.seeds.length === 1 ? '' : 's'}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap font-mono tabular-nums">
                        {new Date(exp.createdAt).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-teal-700 dark:text-[#2DD4BF] font-medium">
                        {exp.aggregate.aiMeanWait.toFixed(2)}s
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {exp.aggregate.fixedMeanWait.toFixed(2)}s
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-mono tabular-nums font-medium ${
                          imp === null
                            ? 'text-slate-400'
                            : imp > 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : imp < 0
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-slate-400'
                        }`}
                      >
                        {imp === null ? 'N/A' : `${imp > 0 ? '↓ ' : imp < 0 ? '↑ ' : ''}${Math.abs(imp).toFixed(1)}%`}
                      </td>
                      <td className="px-6 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => onOpenExperiment(exp)}
                          className="text-xs font-medium text-teal-700 dark:text-[#2DD4BF] hover:underline whitespace-nowrap"
                        >
                          Open results
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function MetricCell({
  label,
  value,
  note,
  accent = 'neutral',
}: {
  label: string;
  value: string;
  note: string;
  accent?: 'neutral' | 'positive' | 'negative';
}) {
  const valueClass =
    accent === 'positive'
      ? 'text-emerald-600 dark:text-emerald-400'
      : accent === 'negative'
        ? 'text-amber-600 dark:text-amber-400'
        : 'text-slate-900 dark:text-slate-100';

  return (
    <div className="p-5 sm:p-6 space-y-1.5">
      <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</div>
      <div className={`font-mono tabular-nums text-2xl sm:text-[28px] font-semibold tracking-tight ${valueClass}`}>
        {value}
      </div>
      <div className="text-[11.5px] text-slate-500 dark:text-slate-400 leading-snug">{note}</div>
    </div>
  );
}

function ArchNode({
  step,
  title,
  subtitle,
  highlight,
}: {
  step: string;
  title: string;
  subtitle: string;
  highlight?: 'teal';
}) {
  return (
    <div
      className={`rounded-lg border px-3.5 py-3 flex flex-col justify-between ${
        highlight === 'teal'
          ? 'border-teal-500/35 bg-teal-500/[0.08]'
          : 'ss-subpanel'
      }`}
    >
      <div className="font-mono text-[10px] text-slate-400 dark:text-slate-500 mb-1">{step}</div>
      <div>
        <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">{title}</div>
        <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 leading-snug">{subtitle}</div>
      </div>
    </div>
  );
}
