import type {
  AppSettings,
  PairedComparisonResult,
  SavedModel,
  ScenarioConfig,
} from '../types/index';
import {
  DEFAULT_HYPERPARAMETERS,
  validateImportedQTable,
} from '../engine/qLearningAgent';
import { DEFAULT_REWARD_CONFIG } from '../engine/rewardCalculator';
import { DEFAULT_SIGNAL_TIMING } from '../engine/signalController';
import { createDefaultCustomScenario } from '../engine/scenarios';

const KEYS = {
  settings: 'smartsignal_settings_v1',
  model: 'smartsignal_model_v1',
  experiments: 'smartsignal_experiments_v1',
  customScenario: 'smartsignal_custom_scenario_v1',
  welcomeDismissed: 'smartsignal_welcome_dismissed_v1',
} as const;

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  reducedMotion: false,
  defaultSpeed: 1,
  defaultScenarioId: 'unbalanced',
  defaultDuration: 300,
  defaultSeed: 42,
  defaultTiming: { ...DEFAULT_SIGNAL_TIMING },
  defaultHyperparameters: { ...DEFAULT_HYPERPARAMETERS },
  defaultEvalEpisodes: 10,
  movingAvgWindow: 20,
  showGridOnCharts: true,
  rewardConfig: { ...DEFAULT_REWARD_CONFIG },
};

function isStorageAvailable(): boolean {
  try {
    const testKey = '__ss_test__';
    window.localStorage.setItem(testKey, '1');
    window.localStorage.removeItem(testKey);
    return true;
  } catch {
    return false;
  }
}

export function loadSettings(): AppSettings {
  if (typeof window === 'undefined' || !isStorageAvailable()) {
    return { ...DEFAULT_SETTINGS };
  }
  try {
    const raw = window.localStorage.getItem(KEYS.settings);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    const validTheme =
      parsed.theme === 'light' || parsed.theme === 'bw' || parsed.theme === 'dark'
        ? parsed.theme
        : DEFAULT_SETTINGS.theme;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      theme: validTheme,
      defaultTiming: { ...DEFAULT_SIGNAL_TIMING, ...(parsed.defaultTiming ?? {}) },
      defaultHyperparameters: {
        ...DEFAULT_HYPERPARAMETERS,
        ...(parsed.defaultHyperparameters ?? {}),
      },
      rewardConfig: { ...DEFAULT_REWARD_CONFIG, ...(parsed.rewardConfig ?? {}) },
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: AppSettings): boolean {
  if (typeof window === 'undefined' || !isStorageAvailable()) return false;
  try {
    window.localStorage.setItem(KEYS.settings, JSON.stringify(settings));
    return true;
  } catch {
    return false;
  }
}

export function loadSavedModel(): SavedModel | null {
  if (typeof window === 'undefined' || !isStorageAvailable()) return null;
  try {
    const raw = window.localStorage.getItem(KEYS.model);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedModel>;
    if (!parsed || typeof parsed !== 'object' || !parsed.qTable) return null;

    const validated = validateImportedQTable({ qTable: parsed.qTable });
    if (!validated.valid || !validated.qTable) return null;

    const safeHistory = Array.isArray(parsed.history) ? parsed.history : [];
    const safeEpisodes =
      typeof parsed.episodesCompleted === 'number' && Number.isFinite(parsed.episodesCompleted)
        ? Math.max(0, Math.floor(parsed.episodesCompleted))
        : safeHistory.length;
    const safeEpsilon =
      typeof parsed.finalEpsilon === 'number' && Number.isFinite(parsed.finalEpsilon)
        ? Math.min(1, Math.max(0, parsed.finalEpsilon))
        : DEFAULT_HYPERPARAMETERS.initialEpsilon;
    const computedExplored = Object.values(validated.qTable).filter((e) => e.visits > 0).length;
    const safeExplored =
      typeof parsed.exploredStates === 'number' && Number.isFinite(parsed.exploredStates)
        ? Math.max(0, Math.min(162, Math.floor(parsed.exploredStates)))
        : computedExplored;

    return {
      id: typeof parsed.id === 'string' ? parsed.id : `model-${Date.now()}`,
      name: typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name : 'Saved Model',
      savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : new Date().toISOString(),
      scenarioId: typeof parsed.scenarioId === 'string' ? parsed.scenarioId : 'unbalanced',
      scenarioName:
        typeof parsed.scenarioName === 'string' ? parsed.scenarioName : 'Saved Scenario',
      hyperparameters: { ...DEFAULT_HYPERPARAMETERS, ...(parsed.hyperparameters ?? {}) },
      rewardConfig: { ...DEFAULT_REWARD_CONFIG, ...(parsed.rewardConfig ?? {}) },
      qTable: validated.qTable,
      episodesCompleted: safeEpisodes,
      exploredStates: safeExplored,
      finalEpsilon: safeEpsilon,
      history: safeHistory,
      explorationTotal:
        typeof parsed.explorationTotal === 'number' && Number.isFinite(parsed.explorationTotal)
          ? Math.max(0, parsed.explorationTotal)
          : 0,
      exploitationTotal:
        typeof parsed.exploitationTotal === 'number' && Number.isFinite(parsed.exploitationTotal)
          ? Math.max(0, parsed.exploitationTotal)
          : 0,
    };
  } catch {
    return null;
  }
}

export function saveModel(model: SavedModel): boolean {
  if (typeof window === 'undefined' || !isStorageAvailable()) return false;
  try {
    window.localStorage.setItem(KEYS.model, JSON.stringify(model));
    return true;
  } catch {
    return false;
  }
}

export function clearSavedModel(): void {
  if (typeof window === 'undefined' || !isStorageAvailable()) return;
  try {
    window.localStorage.removeItem(KEYS.model);
  } catch {
    // ignore
  }
}

export function loadExperiments(): PairedComparisonResult[] {
  if (typeof window === 'undefined' || !isStorageAvailable()) return [];
  try {
    const raw = window.localStorage.getItem(KEYS.experiments);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PairedComparisonResult[]) : [];
  } catch {
    return [];
  }
}

export function saveExperiments(experiments: PairedComparisonResult[]): boolean {
  if (typeof window === 'undefined' || !isStorageAvailable()) return false;
  try {
    // Keep up to 50 recent experiments to stay safely inside browser quota
    window.localStorage.setItem(KEYS.experiments, JSON.stringify(experiments.slice(0, 50)));
    return true;
  } catch {
    return false;
  }
}

export function clearExperiments(): void {
  if (typeof window === 'undefined' || !isStorageAvailable()) return;
  try {
    window.localStorage.removeItem(KEYS.experiments);
  } catch {
    // ignore
  }
}

export function loadCustomScenario(): ScenarioConfig {
  if (typeof window === 'undefined' || !isStorageAvailable()) {
    return createDefaultCustomScenario();
  }
  try {
    const raw = window.localStorage.getItem(KEYS.customScenario);
    if (!raw) return createDefaultCustomScenario();
    const parsed = JSON.parse(raw) as ScenarioConfig;
    if (!parsed || !parsed.rates || !parsed.timing) return createDefaultCustomScenario();
    return { ...createDefaultCustomScenario(), ...parsed, id: 'custom', isCustom: true };
  } catch {
    return createDefaultCustomScenario();
  }
}

export function saveCustomScenario(scenario: ScenarioConfig): boolean {
  if (typeof window === 'undefined' || !isStorageAvailable()) return false;
  try {
    window.localStorage.setItem(KEYS.customScenario, JSON.stringify(scenario));
    return true;
  } catch {
    return false;
  }
}

export function loadWelcomeDismissed(): boolean {
  if (typeof window === 'undefined' || !isStorageAvailable()) return false;
  return window.localStorage.getItem(KEYS.welcomeDismissed) === '1';
}

export function saveWelcomeDismissed(dismissed: boolean): void {
  if (typeof window === 'undefined' || !isStorageAvailable()) return;
  try {
    window.localStorage.setItem(KEYS.welcomeDismissed, dismissed ? '1' : '0');
  } catch {
    // ignore
  }
}

export function exportAllLocalData(): Record<string, unknown> {
  return {
    exportedAt: new Date().toISOString(),
    settings: loadSettings(),
    savedModel: loadSavedModel(),
    experiments: loadExperiments(),
    customScenario: loadCustomScenario(),
  };
}
