import { useEffect, useState } from 'react';
import { Contrast, Download, Moon, RotateCcw, Save, Sun, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { PRESET_SCENARIOS } from '../engine/scenarios';
import { downloadJsonFile } from '../services/exportUtils';
import { DEFAULT_SETTINGS, exportAllLocalData } from '../services/storage';
import type { AppSettings, ThemeMode } from '../types/index';

interface SettingsPageProps {
  settings: AppSettings;
  onSaveSettings: (settings: AppSettings) => void;
  onChangeTheme: (theme: ThemeMode) => void;
  onClearModel: () => void;
  onClearExperiments: () => void;
  onClearTrainingHistory: () => void;
}

export function SettingsPage({
  settings,
  onSaveSettings,
  onChangeTheme,
  onClearModel,
  onClearExperiments,
  onClearTrainingHistory,
}: SettingsPageProps) {
  const [draft, setDraft] = useState<AppSettings>(settings);

  useEffect(() => {
    setDraft((prev) => (prev.theme === settings.theme ? prev : { ...prev, theme: settings.theme }));
  }, [settings.theme]);

  const [notice, setNotice] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<null | 'restore' | 'model' | 'experiments' | 'training'>(null);

  const handleSave = () => {
    onSaveSettings(draft);
    setNotice('Settings saved locally in this browser.');
  };

  const confirmCopy: Record<
    NonNullable<typeof confirmAction>,
    { title: string; desc: string; label: string; run: () => void }
  > = {
    restore: {
      title: 'Restore default settings?',
      desc: 'Resets simulation, training, and appearance preferences back to SmartSignal AI defaults.',
      label: 'Restore Defaults',
      run: () => {
        setDraft({ ...DEFAULT_SETTINGS });
        onSaveSettings({ ...DEFAULT_SETTINGS });
        setNotice('Default settings restored.');
      },
    },
    model: {
      title: 'Clear saved Q-Table?',
      desc: 'Deletes the saved Q-Learning model from browser storage and resets the in-memory agent to untrained zeros.',
      label: 'Clear Q-Table',
      run: () => {
        onClearModel();
        setNotice('Saved Q-Table cleared.');
      },
    },
    experiments: {
      title: 'Clear experiment history?',
      desc: 'Deletes all saved paired AI vs Fixed Timer experiments from local browser storage.',
      label: 'Clear History',
      run: () => {
        onClearExperiments();
        setNotice('Experiment history cleared.');
      },
    },
    training: {
      title: 'Clear training history?',
      desc: 'Removes recorded episode curves from the current Training Lab session.',
      label: 'Clear Curves',
      run: () => {
        onClearTrainingHistory();
        setNotice('Training episode history cleared.');
      },
    },
  };

  return (
    <div className="space-y-6 max-w-4xl ss-animate-in">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Settings
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Configure simulation defaults, training parameters, appearance, and browser-local data management.
        </p>
      </div>

      {/* Appearance */}
      <section className="ss-panel p-6 space-y-4">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Appearance</h3>
        <div className="grid sm:grid-cols-3 gap-4 items-end">
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Theme</span>
            <div className="inline-flex w-full p-1 rounded-lg bg-slate-100 dark:bg-[#0B131F] border border-slate-200 dark:border-white/[0.09]">
              {(
                [
                  { id: 'dark', label: 'Dark', icon: Moon },
                  { id: 'light', label: 'Light', icon: Sun },
                  { id: 'bw', label: 'B&W', icon: Contrast },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={draft.theme === id}
                  onClick={() => {
                    setDraft({ ...draft, theme: id });
                    onChangeTheme(id);
                  }}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    draft.theme === id
                      ? 'bg-white dark:bg-[#1A293B] text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  {label}
                </button>
              ))}
            </div>
          </div>

          <label className="ss-subpanel flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs cursor-pointer h-[40px]">
            <span className="text-slate-700 dark:text-slate-200">Reduced motion</span>
            <input
              type="checkbox"
              checked={draft.reducedMotion}
              onChange={(e) => setDraft({ ...draft, reducedMotion: e.target.checked })}
              className="accent-[#14B8A6]"
            />
          </label>

          <label className="ss-subpanel flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs cursor-pointer h-[40px]">
            <span className="text-slate-700 dark:text-slate-200">Show chart gridlines</span>
            <input
              type="checkbox"
              checked={draft.showGridOnCharts}
              onChange={(e) => setDraft({ ...draft, showGridOnCharts: e.target.checked })}
              className="accent-[#14B8A6]"
            />
          </label>
        </div>
        {draft.theme === 'bw' && (
          <p className="text-[11px] text-slate-600">
            High-contrast black &amp; white monochrome active (dark sidebar, crisp white workspace).
          </p>
        )}
      </section>

      {/* Simulation Defaults */}
      <section className="ss-panel p-6 space-y-4">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Simulation Defaults
        </h3>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <label className="block space-y-1 text-xs">
            <span className="text-slate-500 dark:text-slate-400">Default scenario</span>
            <select
              value={draft.defaultScenarioId}
              onChange={(e) => setDraft({ ...draft, defaultScenarioId: e.target.value })}
              className="ss-input w-full px-3 py-2 text-sm"
            >
              {PRESET_SCENARIOS.map((sc) => (
                <option key={sc.id} value={sc.id}>
                  {sc.name}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1 text-xs">
            <span className="text-slate-500 dark:text-slate-400">Default speed</span>
            <select
              value={draft.defaultSpeed}
              onChange={(e) => setDraft({ ...draft, defaultSpeed: Number(e.target.value) })}
              className="ss-input w-full px-3 py-2 text-sm font-mono"
            >
              {[0.5, 1, 2, 4].map((s) => (
                <option key={s} value={s}>
                  {s}×
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1 text-xs">
            <span className="text-slate-500 dark:text-slate-400">Default duration (s)</span>
            <input
              type="number"
              min={30}
              max={1800}
              step={30}
              value={draft.defaultDuration}
              onChange={(e) => setDraft({ ...draft, defaultDuration: Number(e.target.value) || 300 })}
              className="ss-input w-full font-mono tabular-nums px-3 py-2 text-sm"
            />
          </label>

          <label className="block space-y-1 text-xs">
            <span className="text-slate-500 dark:text-slate-400">Default seed</span>
            <input
              type="number"
              value={draft.defaultSeed}
              onChange={(e) => {
                const parsed = Number(e.target.value);
                if (e.target.value !== '' && Number.isFinite(parsed)) {
                  setDraft({ ...draft, defaultSeed: Math.floor(parsed) });
                }
              }}
              className="ss-input w-full font-mono tabular-nums px-3 py-2 text-sm"
            />
          </label>
        </div>
      </section>

      {/* AI & Reward Settings */}
      <section className="ss-panel p-6 space-y-4">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          AI Evaluation & Reward Settings
        </h3>
        <div className="grid sm:grid-cols-3 gap-4">
          <label className="block space-y-1 text-xs">
            <span className="text-slate-500 dark:text-slate-400">Default paired eval episodes</span>
            <input
              type="number"
              min={1}
              max={50}
              value={draft.defaultEvalEpisodes}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  defaultEvalEpisodes: Math.max(1, Math.min(50, Math.round(Number(e.target.value) || 10))),
                })
              }
              className="ss-input w-full font-mono tabular-nums px-3 py-2 text-sm"
            />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="text-slate-500 dark:text-slate-400">Moving-average window</span>
            <input
              type="number"
              min={2}
              max={100}
              value={draft.movingAvgWindow}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  movingAvgWindow: Math.max(2, Math.min(100, Math.round(Number(e.target.value) || 20))),
                })
              }
              className="ss-input w-full font-mono tabular-nums px-3 py-2 text-sm"
            />
          </label>
          <label className="ss-subpanel flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs self-end cursor-pointer h-[38px]">
            <span className="text-slate-700 dark:text-slate-200">Reward shaping</span>
            <input
              type="checkbox"
              checked={draft.rewardConfig.useShaping}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  rewardConfig: { ...draft.rewardConfig, useShaping: e.target.checked },
                })
              }
              className="accent-[#14B8A6]"
            />
          </label>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          When reward shaping is disabled (default), reward strictly equals −(waiting vehicles). Enabling shaping adds an explicit switch penalty ({draft.rewardConfig.switchPenalty}).
        </p>
      </section>

      {/* Save / Data Management */}
      <section className="ss-panel p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Data Management (Browser-local storage)
          </h3>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleSave}
              className="ss-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-lg"
            >
              <Save className="w-4 h-4" />
              Save Settings
            </button>
            <button
              type="button"
              onClick={() => setConfirmAction('restore')}
              className="ss-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Restore Defaults
            </button>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-3 border-t border-slate-100 dark:border-white/[0.06]">
          <button
            type="button"
            onClick={() => downloadJsonFile('smartsignal-local-backup.json', exportAllLocalData())}
            className="ss-btn-secondary inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg"
          >
            <Download className="w-3.5 h-3.5" />
            Export All Data
          </button>
          <button
            type="button"
            onClick={() => setConfirmAction('training')}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-red-500/25 text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear Training History
          </button>
          <button
            type="button"
            onClick={() => setConfirmAction('model')}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-red-500/25 text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear Saved Q-Table
          </button>
          <button
            type="button"
            onClick={() => setConfirmAction('experiments')}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-red-500/25 text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear Experiment History
          </button>
        </div>

        {notice && (
          <div className="text-xs rounded-lg border border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 px-3 py-2">
            {notice}
          </div>
        )}
      </section>

      {confirmAction && (
        <ConfirmDialog
          open
          title={confirmCopy[confirmAction].title}
          description={confirmCopy[confirmAction].desc}
          confirmLabel={confirmCopy[confirmAction].label}
          destructive={confirmAction !== 'restore'}
          onCancel={() => setConfirmAction(null)}
          onConfirm={() => {
            confirmCopy[confirmAction].run();
            setConfirmAction(null);
          }}
        />
      )}
    </div>
  );
}
