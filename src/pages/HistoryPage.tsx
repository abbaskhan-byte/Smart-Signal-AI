import { useMemo, useState } from 'react';
import {
  Check,
  Download,
  ExternalLink,
  History,
  Pencil,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { EmptyState } from '../components/common/EmptyState';
import { downloadJsonFile, downloadTextFile, experimentToCsv } from '../services/exportUtils';
import type { PairedComparisonResult } from '../types/index';

interface HistoryPageProps {
  experiments: PairedComparisonResult[];
  onOpenExperiment: (exp: PairedComparisonResult) => void;
  onAnalyzeExperiment: (exp: PairedComparisonResult) => void;
  onRenameExperiment: (id: string, name: string) => void;
  onDeleteExperiment: (id: string) => void;
  onClearAll: () => void;
}

export function HistoryPage({
  experiments,
  onOpenExperiment,
  onAnalyzeExperiment,
  onRenameExperiment,
  onDeleteExperiment,
  onClearAll,
}: HistoryPageProps) {
  const [search, setSearch] = useState('');
  const [scenarioFilter, setScenarioFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState<'date-desc' | 'date-asc' | 'imp-desc' | 'wait-asc'>('date-desc');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<PairedComparisonResult | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const scenarioOptions = useMemo(() => {
    const names = Array.from(new Set(experiments.map((e) => e.scenario.name)));
    return ['ALL', ...names];
  }, [experiments]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...experiments]
      .filter((e) => {
        if (q && !e.name.toLowerCase().includes(q) && !e.scenario.name.toLowerCase().includes(q)) {
          return false;
        }
        if (scenarioFilter !== 'ALL' && e.scenario.name !== scenarioFilter) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'date-asc') return a.createdAt.localeCompare(b.createdAt);
        if (sortBy === 'imp-desc') {
          return (b.aggregate.meanImprovementPct ?? -9999) - (a.aggregate.meanImprovementPct ?? -9999);
        }
        if (sortBy === 'wait-asc') {
          return a.aggregate.aiMeanWait - b.aggregate.aiMeanWait;
        }
        return b.createdAt.localeCompare(a.createdAt);
      });
  }, [experiments, search, scenarioFilter, sortBy]);

  return (
    <div className="space-y-6 ss-animate-in">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Experiment History
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Saved paired comparisons stored locally in this browser. Local history is browser-specific and may not persist across devices.
          </p>
        </div>
        {experiments.length > 0 && (
          <button
            type="button"
            onClick={() => setConfirmClearAll(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-red-500/30 text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors self-start md:self-auto"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear All History
          </button>
        )}
      </div>

      {/* Filters */}
      <section className="ss-panel p-4 grid sm:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search experiment name..."
            aria-label="Search experiments"
            className="ss-input w-full pl-9 pr-3 py-2 text-sm"
          />
        </div>
        <select
          value={scenarioFilter}
          onChange={(e) => setScenarioFilter(e.target.value)}
          aria-label="Filter by scenario"
          className="ss-input px-3 py-2 text-sm"
        >
          {scenarioOptions.map((opt) => (
            <option key={opt} value={opt}>
              {opt === 'ALL' ? 'All scenarios' : opt}
            </option>
          ))}
        </select>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
          aria-label="Sort experiments"
          className="ss-input px-3 py-2 text-sm"
        >
          <option value="date-desc">Newest first</option>
          <option value="date-asc">Oldest first</option>
          <option value="imp-desc">Highest AI improvement</option>
          <option value="wait-asc">Lowest AI wait time</option>
        </select>
      </section>

      {/* Experiments Table */}
      <section className="ss-panel overflow-hidden">
        {filtered.length === 0 ? (
          <EmptyState
            icon={History}
            title={
              experiments.length === 0
                ? 'No experiments saved yet'
                : 'No matching experiments'
            }
            description={
              experiments.length === 0
                ? 'Complete a comparison in AI vs Fixed Timer and click Save Experiment to store it here.'
                : 'Try adjusting your search query or scenario filter.'
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200/80 dark:border-white/[0.07] text-[11px] font-medium text-slate-500">
                  <th className="px-5 py-3 text-left">Experiment</th>
                  <th className="px-4 py-3 text-left">Date</th>
                  <th className="px-4 py-3 text-right">Seeds</th>
                  <th className="px-4 py-3 text-right">Fixed Wait</th>
                  <th className="px-4 py-3 text-right text-teal-700 dark:text-[#2DD4BF]">AI Wait</th>
                  <th className="px-4 py-3 text-right">Improvement</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                {filtered.map((exp) => {
                  const imp = exp.aggregate.meanImprovementPct;
                  const isEditing = editingId === exp.id;
                  return (
                    <tr key={exp.id} className="hover:bg-slate-50 dark:hover:bg-white/[0.025] transition-colors">
                      <td className="px-5 py-3">
                        {isEditing ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={editingName}
                              onChange={(e) => setEditingName(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  if (editingName.trim()) {
                                    onRenameExperiment(exp.id, editingName.trim());
                                  }
                                  setEditingId(null);
                                } else if (e.key === 'Escape') {
                                  setEditingId(null);
                                }
                              }}
                              className="ss-input px-2 py-1 text-xs"
                              autoFocus
                            />
                            <button
                              type="button"
                              aria-label="Save experiment name"
                              onClick={() => {
                                if (editingName.trim()) {
                                  onRenameExperiment(exp.id, editingName.trim());
                                }
                                setEditingId(null);
                              }}
                              className="p-1.5 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10 rounded"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label="Cancel rename"
                              onClick={() => setEditingId(null)}
                              className="p-1.5 text-slate-400 hover:bg-slate-500/10 rounded"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div>
                            <div className="font-medium text-slate-900 dark:text-slate-100">
                              {exp.name}
                            </div>
                            <div className="text-xs text-slate-500">
                              {exp.scenario.name} · {exp.duration}s ·{' '}
                              {exp.modelSummary.isUntrainedBaseline
                                ? 'Untrained baseline'
                                : `${exp.modelSummary.episodesCompleted} ep model`}
                            </div>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs font-mono tabular-nums text-slate-500 whitespace-nowrap">
                        {new Date(exp.createdAt).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300">
                        {exp.seeds.length}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300">
                        {exp.aggregate.fixedMeanWait.toFixed(2)}s
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-xs font-medium text-teal-700 dark:text-[#2DD4BF]">
                        {exp.aggregate.aiMeanWait.toFixed(2)}s
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-mono tabular-nums text-xs font-medium ${
                          imp === null
                            ? 'text-slate-400'
                            : imp > 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : imp < 0
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-slate-400'
                        }`}
                      >
                        {imp === null ? 'N/A' : `${imp > 0 ? '+' : ''}${imp.toFixed(1)}%`}
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <IconBtn
                            label={`Open ${exp.name}`}
                            onClick={() => onOpenExperiment(exp)}
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </IconBtn>
                          <IconBtn
                            label={`Analyze ${exp.name} with Gemini`}
                            onClick={() => onAnalyzeExperiment(exp)}
                          >
                            <Sparkles className="w-3.5 h-3.5 text-violet-600 dark:text-[#A78BFA]" />
                          </IconBtn>
                          <IconBtn
                            label={`Rename ${exp.name}`}
                            onClick={() => {
                              setEditingId(exp.id);
                              setEditingName(exp.name);
                            }}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </IconBtn>
                          <IconBtn
                            label={`Export ${exp.name} as CSV`}
                            onClick={() =>
                              downloadTextFile(
                                `smartsignal-${exp.id}.csv`,
                                experimentToCsv(exp),
                                'text/csv;charset=utf-8'
                              )
                            }
                          >
                            <Download className="w-3.5 h-3.5" />
                          </IconBtn>
                          <IconBtn
                            label={`Export ${exp.name} as JSON`}
                            onClick={() => downloadJsonFile(`smartsignal-${exp.id}.json`, exp)}
                          >
                            <span className="text-[10px] font-mono font-semibold">{}</span>
                          </IconBtn>
                          <IconBtn
                            label={`Delete ${exp.name}`}
                            onClick={() => setDeleteTarget(exp)}
                          >
                            <Trash2 className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
                          </IconBtn>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete saved experiment?"
        description={`This will permanently remove "${deleteTarget?.name ?? ''}" from your browser's local history.`}
        confirmLabel="Delete"
        destructive
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) onDeleteExperiment(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />

      <ConfirmDialog
        open={confirmClearAll}
        title="Clear all experiment history?"
        description="All saved paired experiments in this browser will be permanently removed. Export any needed JSON or CSV files first."
        confirmLabel="Clear All"
        destructive
        onCancel={() => setConfirmClearAll(false)}
        onConfirm={() => {
          onClearAll();
          setConfirmClearAll(false);
        }}
      />
    </div>
  );
}

function IconBtn({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-white/[0.07] transition-colors"
    >
      {children}
    </button>
  );
}
