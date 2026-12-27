import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Copy,
  Download,
  FileText,
  GitCompare,
  Loader2,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { EmptyState } from '../components/common/EmptyState';
import {
  fetchAnalystHealth,
  requestTrafficAnalysis,
  type AnalystActionType,
  type AnalystHealthStatus,
} from '../services/geminiClient';
import { downloadTextFile } from '../services/exportUtils';
import type {
  AnalystMessage,
  DecisionSnapshot,
  PairedComparisonResult,
  ScenarioConfig,
  SimulationMetrics,
} from '../types/index';

interface AnalystPageProps {
  experiments: PairedComparisonResult[];
  selectedExperimentId: string | null;
  onSelectExperimentId: (id: string | null) => void;
  latestSnapshot: DecisionSnapshot | null;
  latestSimMetrics: SimulationMetrics | null;
  activeScenario: ScenarioConfig;
  messages: AnalystMessage[];
  onMessagesChange: (messages: AnalystMessage[]) => void;
  pendingAction: { type: AnalystActionType; snapshot?: DecisionSnapshot } | null;
  onClearPendingAction: () => void;
}

const EXAMPLE_PROMPTS = [
  'Why did the AI request a switch?',
  'Which direction experienced the most congestion?',
  'Did Q-Learning outperform the fixed timer?',
  'What does the negative reward mean?',
  'How can I improve this experiment?',
  'Explain these results in simple university-level language.',
  'What are the limitations of this Q-Learning approach?',
];

export function AnalystPage({
  experiments,
  selectedExperimentId,
  onSelectExperimentId,
  latestSnapshot,
  latestSimMetrics,
  activeScenario,
  messages,
  onMessagesChange,
  pendingAction,
  onClearPendingAction,
}: AnalystPageProps) {
  const [health, setHealth] = useState<AnalystHealthStatus | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [lastRequest, setLastRequest] = useState<{
    actionType: AnalystActionType;
    question?: string;
    snapshotOverride?: DecisionSnapshot;
  } | null>(null);

  useEffect(() => {
    let active = true;
    fetchAnalystHealth()
      .then((h) => {
        if (active) setHealth(h);
      })
      .catch(() => {
        if (active) setHealthError('Unable to check Gemini service status.');
      });
    return () => {
      active = false;
    };
  }, []);

  const selectedExperiment =
    experiments.find((e) => e.id === selectedExperimentId) ?? experiments[0] ?? null;

  const buildContextPayload = (
    actionType: AnalystActionType,
    snapshotOverride?: DecisionSnapshot
  ): { context: Record<string, unknown> | null; label: string } => {
    const snap = snapshotOverride ?? latestSnapshot;

    if (actionType === 'explain-decision') {
      if (!snap) return { context: null, label: '' };
      return {
        context: {
          sourceType: 'live-simulation-decision-snapshot',
          scenario: {
            name: activeScenario.name,
            ratesPerMin: activeScenario.rates,
          },
          decisionSnapshot: snap,
        },
        label: `Decision snapshot at t=${snap.time}s (${snap.stateKey})`,
      };
    }

    if (selectedExperiment && (actionType === 'compare-controllers' || actionType === 'generate-report')) {
      return {
        context: {
          sourceType: 'saved-paired-experiment',
          experiment: {
            id: selectedExperiment.id,
            name: selectedExperiment.name,
            createdAt: selectedExperiment.createdAt,
            scenario: selectedExperiment.scenario,
            durationSeconds: selectedExperiment.duration,
            seeds: selectedExperiment.seeds,
            modelSummary: selectedExperiment.modelSummary,
            aggregateMetrics: selectedExperiment.aggregate,
            perSeedSummary: selectedExperiment.episodes.map((ep) => ({
              seed: ep.seed,
              fixedAvgWait: ep.fixed.avgWaitingTime,
              aiAvgWait: ep.ai.avgWaitingTime,
              improvementPct: ep.improvementPct,
              fixedPassed: ep.fixed.vehiclesPassed,
              aiPassed: ep.ai.vehiclesPassed,
              fixedRemaining: ep.fixed.vehiclesRemaining,
              aiRemaining: ep.ai.vehiclesRemaining,
              fixedReward: ep.fixed.cumulativeReward,
              aiReward: ep.ai.cumulativeReward,
            })),
          },
        },
        label: `Experiment: ${selectedExperiment.name}`,
      };
    }

    if (actionType === 'analyze-congestion') {
      if (latestSimMetrics) {
        return {
          context: {
            sourceType: 'live-simulation-metrics',
            scenario: activeScenario,
            controllerMode: snap?.controllerMode ?? 'unknown',
            metrics: latestSimMetrics,
          },
          label: `Live simulation (${activeScenario.name}, t=${latestSimMetrics.simTime.toFixed(1)}s)`,
        };
      }
      if (selectedExperiment) {
        return {
          context: {
            sourceType: 'saved-paired-experiment',
            scenario: selectedExperiment.scenario,
            aggregateMetrics: selectedExperiment.aggregate,
            directionalSample: selectedExperiment.episodes[0]?.ai ?? null,
          },
          label: `Experiment: ${selectedExperiment.name}`,
        };
      }
      return { context: null, label: '' };
    }

    if (selectedExperiment || latestSimMetrics || snap) {
      return {
        context: {
          sourceType: selectedExperiment ? 'saved-paired-experiment-and-live' : 'live-simulation',
          selectedExperiment: selectedExperiment
            ? {
                name: selectedExperiment.name,
                scenario: selectedExperiment.scenario,
                durationSeconds: selectedExperiment.duration,
                seeds: selectedExperiment.seeds,
                modelSummary: selectedExperiment.modelSummary,
                aggregateMetrics: selectedExperiment.aggregate,
              }
            : null,
          liveSimulationMetrics: latestSimMetrics,
          latestDecisionSnapshot: snap,
        },
        label: selectedExperiment
          ? `Experiment: ${selectedExperiment.name}`
          : `Live simulation (${activeScenario.name})`,
      };
    }

    return { context: null, label: '' };
  };

  const runAnalysis = async (
    actionType: AnalystActionType,
    customQuestion?: string,
    snapshotOverride?: DecisionSnapshot
  ) => {
    const { context, label } = buildContextPayload(actionType, snapshotOverride);
    if (!context) {
      const msg: AnalystMessage = {
        id: `err-${Date.now()}`,
        role: 'error',
        actionType,
        content:
          actionType === 'explain-decision'
            ? 'No live decision snapshot is available yet. Run or step the Live Simulation first so Gemini can analyze a real recorded decision.'
            : actionType === 'compare-controllers' || actionType === 'generate-report'
              ? 'No saved paired experiment is selected. Run and save a comparison in AI vs Fixed Timer first.'
              : 'No simulation data or saved experiment is available yet. Run a simulation or paired comparison first.',
        timestamp: new Date().toISOString(),
      };
      onMessagesChange([...messages, msg]);
      return;
    }

    setLoading(true);
    setLastRequest({ actionType, question: customQuestion, snapshotOverride });

    const userLabel =
      customQuestion ||
      (actionType === 'explain-decision'
        ? 'Explain the current recorded AI decision.'
        : actionType === 'analyze-congestion'
          ? 'Analyze traffic congestion and bottlenecks.'
          : actionType === 'compare-controllers'
            ? 'Compare Fixed Timer vs Q-Learning results.'
            : 'Generate a structured 10-section academic report.');

    const userMsg: AnalystMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      actionType,
      content: userLabel,
      contextLabel: label,
      timestamp: new Date().toISOString(),
    };
    const nextHistory = [...messages, userMsg];
    onMessagesChange(nextHistory);

    try {
      const res = await requestTrafficAnalysis({
        actionType,
        context,
        question: customQuestion,
      });

      const assistantMsg: AnalystMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        actionType,
        content: res.analysis,
        contextLabel: label,
        model: res.model,
        timestamp: res.generatedAt,
        snapshotUsed: actionType === 'explain-decision' ? snapshotOverride ?? latestSnapshot : null,
      };
      onMessagesChange([...nextHistory, assistantMsg]);
    } catch (err) {
      const errMsg: AnalystMessage = {
        id: `err-${Date.now()}`,
        role: 'error',
        actionType,
        content:
          err instanceof Error
            ? err.message
            : 'Gemini analysis failed. Core simulation and Q-Learning remain functional.',
        contextLabel: label,
        timestamp: new Date().toISOString(),
      };
      onMessagesChange([...nextHistory, errMsg]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (pendingAction) {
      const { type, snapshot } = pendingAction;
      onClearPendingAction();
      runAnalysis(type, undefined, snapshot);
    }
  }, [pendingAction]);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // ignore clipboard errors in restricted frames
    }
  };

  return (
    <div className="space-y-6 ss-animate-in">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div>
          <div className="text-xs font-medium text-violet-700 dark:text-[#A78BFA] mb-1">
            Explanatory AI Layer · Separate from RL Control Loop
          </div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            AI Traffic Analyst
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Transform recorded simulation data into clear explanations, congestion insights, and structured experiment reports.
          </p>
        </div>
        <div className="text-xs text-slate-500 dark:text-slate-400">
          {health ? (
            health.geminiConfigured ? (
              <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                Gemini ready · Model: {health.model}
              </span>
            ) : (
              <span className="text-amber-700 dark:text-amber-400 font-medium">
                Gemini not configured on server (simulation works normally)
              </span>
            )
          ) : healthError ? (
            <span className="text-amber-700 dark:text-amber-400">{healthError}</span>
          ) : (
            <span className="inline-flex items-center gap-1.5">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Checking AI service…
            </span>
          )}
        </div>
      </div>

      {/* Data Source Selector */}
      <section className="ss-panel p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex-1 min-w-0">
          <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
            Selected Experiment Context
          </label>
          <select
            value={selectedExperiment?.id ?? ''}
            onChange={(e) => onSelectExperimentId(e.target.value || null)}
            className="ss-input w-full max-w-md px-3 py-2 text-sm"
          >
            {experiments.length === 0 ? (
              <option value="">No saved paired experiments yet</option>
            ) : (
              experiments.map((exp) => (
                <option key={exp.id} value={exp.id}>
                  {exp.name} ({exp.scenario.shortLabel})
                </option>
              ))
            )}
          </select>
        </div>
        <div className="text-xs text-slate-500 dark:text-slate-400 space-y-0.5 md:text-right">
          <div>
            Live snapshot:{' '}
            <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
              {latestSnapshot ? `Available (t=${latestSnapshot.time}s)` : 'None yet'}
            </span>
          </div>
          <div>
            Gemini analyzes supplied facts only — it does not control traffic signals.
          </div>
        </div>
      </section>

      {/* Quick Action Cards */}
      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <ActionCard
          icon={Sparkles}
          title="Explain AI Decision"
          desc="Separates recorded facts & Q-values from Gemini interpretation."
          disabled={loading}
          onClick={() => runAnalysis('explain-decision')}
        />
        <ActionCard
          icon={AlertCircle}
          title="Analyze Congestion"
          desc="Identify bottlenecks and propose follow-up simulation tests."
          disabled={loading}
          onClick={() => runAnalysis('analyze-congestion')}
        />
        <ActionCard
          icon={GitCompare}
          title="Compare Controllers"
          desc="Fair interpretation of Fixed Timer vs Q-Learning metrics."
          disabled={loading}
          onClick={() => runAnalysis('compare-controllers')}
        />
        <ActionCard
          icon={FileText}
          title="Generate Academic Report"
          desc="Drafts a 10-section Markdown report from saved results."
          disabled={loading}
          onClick={() => runAnalysis('generate-report')}
        />
      </div>

      {/* Conversation Area */}
      <section className="ss-panel flex flex-col min-h-[420px] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-white/[0.07] flex items-center justify-between gap-3">
          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Analysis Workspace
          </div>
          <div className="flex items-center gap-2">
            {lastRequest && (
              <button
                type="button"
                disabled={loading}
                onClick={() =>
                  runAnalysis(
                    lastRequest.actionType,
                    lastRequest.question,
                    lastRequest.snapshotOverride
                  )
                }
                className="ss-btn-secondary inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg disabled:opacity-40"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Regenerate
              </button>
            )}
            <button
              type="button"
              disabled={messages.length === 0 || loading}
              onClick={() => onMessagesChange([])}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/[0.05] disabled:opacity-40 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear
            </button>
          </div>
        </div>

        <div className="flex-1 p-5 space-y-4 overflow-y-auto max-h-[540px]">
          {messages.length === 0 ? (
            <EmptyState
              icon={Sparkles}
              title="Ready to analyze your recorded traffic data"
              description="Choose one of the analysis cards above or ask a question below. Every request sends structured JSON facts to the server-side Gemini endpoint."
            />
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`rounded-xl p-4 text-sm leading-relaxed space-y-2.5 ${
                  msg.role === 'user'
                    ? 'bg-slate-100 dark:bg-[#152436] ml-auto max-w-2xl border border-slate-200/70 dark:border-white/[0.07]'
                    : msg.role === 'error'
                      ? 'bg-red-500/10 border border-red-500/25 text-red-700 dark:text-red-300'
                      : 'bg-violet-500/[0.05] border border-violet-500/20'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                  <span
                    className={`font-semibold ${
                      msg.role === 'assistant'
                        ? 'text-violet-700 dark:text-[#A78BFA]'
                        : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {msg.role === 'user'
                      ? 'Your Request'
                      : msg.role === 'error'
                        ? 'AI Service Notice'
                        : `Gemini Analysis · ${msg.model ?? 'gemini'}`}
                  </span>
                  <div className="flex items-center gap-2.5">
                    {msg.contextLabel && <span>{msg.contextLabel}</span>}
                    {msg.role === 'assistant' && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleCopy(msg.id, msg.content)}
                          className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-200 transition-colors"
                          aria-label="Copy response"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          {copiedId === msg.id ? 'Copied' : 'Copy'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            downloadTextFile(
                              `smartsignal-analysis-${msg.id}.md`,
                              msg.content,
                              'text/markdown;charset=utf-8'
                            )
                          }
                          className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-200 transition-colors"
                          aria-label="Export response as Markdown"
                        >
                          <Download className="w-3.5 h-3.5" />
                          .md
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {msg.snapshotUsed && (
                  <div className="ss-subpanel px-3 py-2 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                    Recorded Decision: {msg.snapshotUsed.stateKey} · Action: {msg.snapshotUsed.appliedAction} (requested {msg.snapshotUsed.requestedAction}) · Reward: {msg.snapshotUsed.reward}
                    {msg.snapshotUsed.qValues
                      ? ` · Q(KEEP)=${msg.snapshotUsed.qValues.KEEP.toFixed(3)}, Q(SWITCH)=${msg.snapshotUsed.qValues.SWITCH.toFixed(3)}`
                      : ''}
                  </div>
                )}

                <div className="whitespace-pre-wrap text-slate-800 dark:text-slate-200">
                  {msg.content}
                </div>
              </div>
            ))
          )}

          {loading && (
            <div className="flex items-center gap-2.5 text-sm text-violet-700 dark:text-[#A78BFA] px-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              Analyzing supplied simulation data with Gemini…
            </div>
          )}
        </div>

        {/* Example prompts + Input */}
        <div className="border-t border-slate-200/80 dark:border-white/[0.07] p-4 space-y-3 bg-slate-50/50 dark:bg-white/[0.01]">
          <div className="flex flex-wrap gap-1.5">
            {EXAMPLE_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={loading}
                onClick={() => runAnalysis('ask', prompt)}
                className="px-2.5 py-1 text-xs rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#0B131F] text-slate-600 dark:text-slate-300 hover:border-violet-500/40 hover:text-slate-900 dark:hover:text-slate-100 disabled:opacity-40 transition-colors"
              >
                {prompt}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              const q = question.trim();
              if (!q || loading) return;
              setQuestion('');
              runAnalysis('ask', q);
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask about the selected experiment or live simulation..."
              aria-label="Ask about this experiment"
              className="ss-input flex-1 px-3.5 py-2.5 text-sm"
            />
            <button
              type="submit"
              disabled={loading || !question.trim()}
              className="ss-btn-primary inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg disabled:opacity-40 whitespace-nowrap"
            >
              <Send className="w-4 h-4" />
              Ask
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}

function ActionCard({
  icon: Icon,
  title,
  desc,
  disabled,
  onClick,
}: {
  icon: typeof Sparkles;
  title: string;
  desc: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="ss-panel text-left hover:!border-violet-500/45 p-4 space-y-2 transition-colors disabled:opacity-45 group"
    >
      <div className="w-8 h-8 rounded-lg bg-violet-500/10 border border-violet-500/20 flex items-center justify-center text-violet-600 dark:text-[#A78BFA]">
        <Icon className="w-4 h-4" />
      </div>
      <div className="space-y-0.5">
        <div className="text-[13px] font-semibold text-slate-900 dark:text-slate-100">{title}</div>
        <div className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">{desc}</div>
      </div>
    </button>
  );
}
