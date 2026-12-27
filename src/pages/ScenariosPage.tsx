import { useEffect, useMemo, useState } from 'react';
import { Check, Play, ShieldAlert } from 'lucide-react';
import { PRESET_SCENARIOS, validateScenarioConfig } from '../engine/scenarios';
import type { Direction, ScenarioConfig } from '../types/index';

interface ScenariosPageProps {
  selectedScenarioId: string;
  customScenario: ScenarioConfig;
  onUpdateCustomScenario: (scenario: ScenarioConfig) => void;
  onSelectScenario: (scenario: ScenarioConfig) => void;
  onRunScenario: (scenario: ScenarioConfig) => void;
}

export function ScenariosPage({
  selectedScenarioId,
  customScenario,
  onUpdateCustomScenario,
  onSelectScenario,
  onRunScenario,
}: ScenariosPageProps) {
  const [draft, setDraft] = useState<ScenarioConfig>(customScenario);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    setDraft(customScenario);
  }, [customScenario]);

  const errors = useMemo(() => validateScenarioConfig(draft), [draft]);

  const handleSaveCustom = (runAfter: boolean) => {
    setSavedNotice(null);
    if (errors.length > 0) return;
    const finalized: ScenarioConfig = { ...draft, id: 'custom', isCustom: true };
    onUpdateCustomScenario(finalized);
    onSelectScenario(finalized);
    setSavedNotice('Custom scenario validated and selected.');
    if (runAfter) {
      onRunScenario(finalized);
    }
  };

  return (
    <div className="space-y-8 ss-animate-in">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Traffic Scenarios
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Illustrative simulation arrival parameters (vehicles per simulated minute) — not measured real-world city traffic data.
        </p>
      </div>

      {/* Scenarios A–F Grid */}
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-5">
        {PRESET_SCENARIOS.map((sc) => {
          const isSelected = selectedScenarioId === sc.id;
          const maxRate = Math.max(30, sc.rates.N, sc.rates.S, sc.rates.E, sc.rates.W);

          return (
            <article
              key={sc.id}
              className={`ss-panel p-5 flex flex-col justify-between gap-4 transition-colors ${
                isSelected ? '!border-teal-500/60' : ''
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {sc.intensity} intensity · {sc.duration}s default
                    </div>
                    <h3 className="text-[15px] font-semibold tracking-tight text-slate-900 dark:text-slate-100 mt-0.5">
                      {sc.name}
                    </h3>
                  </div>
                  {isSelected && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 dark:text-[#2DD4BF] shrink-0">
                      <Check className="w-3.5 h-3.5" />
                      Selected
                    </span>
                  )}
                </div>

                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {sc.description}
                </p>

                {sc.emergencyMode && (
                  <div className="flex items-start gap-2 text-[11px] rounded-lg border border-amber-500/20 bg-amber-500/[0.08] text-amber-800 dark:text-amber-300 px-3 py-2 leading-relaxed">
                    <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>
                      Optional rule-based simulation extension ({sc.emergencyDirection} approach at t={sc.emergencyArrivalTime}s). Not learned automatically by the 2-action Q-Learning agent and not certified for real emergency control.
                    </span>
                  </div>
                )}

                {/* Directional demand bars */}
                <div className="space-y-2 pt-1">
                  {(['N', 'S', 'E', 'W'] as const).map((dir) => (
                    <div key={dir} className="flex items-center gap-2.5 text-xs">
                      <span className="w-4 font-mono font-semibold text-slate-500 dark:text-slate-400">
                        {dir}
                      </span>
                      <div className="flex-1 h-1.5 rounded-full bg-slate-200/80 dark:bg-white/[0.07] overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-150 ${
                            sc.rates[dir] >= 20 ? 'bg-amber-400' : 'bg-[#14B8A6]'
                          }`}
                          style={{ width: `${Math.min(100, (sc.rates[dir] / maxRate) * 100)}%` }}
                        />
                      </div>
                      <span className="w-16 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {sc.rates[dir]} veh/m
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2 pt-3 border-t border-slate-100 dark:border-white/[0.06]">
                <button
                  type="button"
                  onClick={() => onSelectScenario(sc)}
                  className="ss-btn-secondary flex-1 px-3 py-2 text-xs font-medium rounded-lg"
                >
                  {isSelected ? 'Selected' : 'Select'}
                </button>
                <button
                  type="button"
                  onClick={() => onRunScenario(sc)}
                  className="ss-btn-primary flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  Run Simulation
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {/* Scenario G — Custom Scenario Builder */}
      <section className="ss-panel p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-[17px] font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              Custom Scenario Builder
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Configure directional arrival rates (vehicles per simulated minute), duration, and safe signal timing bounds.
            </p>
          </div>
          {selectedScenarioId === 'custom' && (
            <span className="text-xs font-medium text-teal-700 dark:text-[#2DD4BF]">
              Currently selected
            </span>
          )}
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {(['N', 'S', 'E', 'W'] as Direction[]).map((dir) => {
            const labels: Record<Direction, string> = {
              N: 'North arrival (veh/min)',
              S: 'South arrival (veh/min)',
              E: 'East arrival (veh/min)',
              W: 'West arrival (veh/min)',
            };
            return (
              <label key={dir} className="block space-y-1">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {labels[dir]}
                </span>
                <input
                  type="number"
                  min={0}
                  max={60}
                  value={draft.rates[dir]}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      rates: { ...draft.rates, [dir]: Number(e.target.value) },
                    })
                  }
                  className="ss-input w-full font-mono tabular-nums px-3 py-2 text-sm"
                />
              </label>
            );
          })}
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-6 gap-4 pt-3 border-t border-slate-100 dark:border-white/[0.06]">
          <NumberField
            label="Duration (s)"
            value={draft.duration}
            min={30}
            max={1800}
            onChange={(v) => setDraft({ ...draft, duration: Math.round(v) })}
          />
          <NumberField
            label="Min green (s)"
            value={draft.timing.minGreen}
            min={2}
            max={60}
            onChange={(v) => setDraft({ ...draft, timing: { ...draft.timing, minGreen: v } })}
          />
          <NumberField
            label="Max green (s)"
            value={draft.timing.maxGreen}
            min={5}
            max={120}
            onChange={(v) => setDraft({ ...draft, timing: { ...draft.timing, maxGreen: v } })}
          />
          <NumberField
            label="Fixed green (s)"
            value={draft.timing.fixedGreenDuration}
            min={2}
            max={120}
            onChange={(v) =>
              setDraft({ ...draft, timing: { ...draft.timing, fixedGreenDuration: v } })
            }
          />
          <NumberField
            label="Yellow (s)"
            value={draft.timing.yellowDuration}
            min={1}
            max={10}
            onChange={(v) =>
              setDraft({ ...draft, timing: { ...draft.timing, yellowDuration: v } })
            }
          />
          <NumberField
            label="All-red (s)"
            value={draft.timing.allRedDuration}
            min={0}
            max={5}
            onChange={(v) =>
              setDraft({ ...draft, timing: { ...draft.timing, allRedDuration: v } })
            }
          />
        </div>

        {errors.length > 0 && (
          <div className="rounded-lg border border-red-500/25 bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-300 space-y-1">
            {errors.map((err) => (
              <div key={err}>{err}</div>
            ))}
          </div>
        )}

        {savedNotice && errors.length === 0 && (
          <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
            {savedNotice}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={errors.length > 0}
            onClick={() => handleSaveCustom(false)}
            className="ss-btn-secondary px-4 py-2 text-sm font-medium rounded-lg disabled:opacity-40"
          >
            Save & Select Custom
          </button>
          <button
            type="button"
            disabled={errors.length > 0}
            onClick={() => handleSaveCustom(true)}
            className="ss-btn-primary inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg disabled:opacity-40"
          >
            <Play className="w-4 h-4 fill-current" />
            Save & Run Simulation
          </button>
        </div>
      </section>
    </div>
  );
}

function NumberField({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (val: number) => void;
}) {
  return (
    <label className="block space-y-1">
      <span className="text-xs font-medium text-slate-700 dark:text-slate-300">{label}</span>
      <input
        type="number"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="ss-input w-full font-mono tabular-nums px-3 py-2 text-sm"
      />
    </label>
  );
}
