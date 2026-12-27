import { useEffect, useRef, useState } from 'react';
import { AppShell } from './components/layout/AppShell';
import { cloneQTable, createEmptyQTable } from './engine/qLearningAgent';
import { getScenarioById } from './engine/scenarios';
import { AnalystPage } from './pages/AnalystPage';
import { ComparisonPage } from './pages/ComparisonPage';
import { HistoryPage } from './pages/HistoryPage';
import { HowItWorksPage } from './pages/HowItWorksPage';
import { LiveSimulationPage } from './pages/LiveSimulationPage';
import { OverviewPage } from './pages/OverviewPage';
import { ScenariosPage } from './pages/ScenariosPage';
import { SettingsPage } from './pages/SettingsPage';
import { TrainingLabPage } from './pages/TrainingLabPage';
import type { AnalystActionType } from './services/geminiClient';
import {
  clearExperiments,
  clearSavedModel,
  loadCustomScenario,
  loadExperiments,
  loadSavedModel,
  loadSettings,
  loadWelcomeDismissed,
  saveCustomScenario,
  saveExperiments,
  saveModel,
  saveSettings,
  saveWelcomeDismissed,
} from './services/storage';
import type {
  AnalystMessage,
  AppSettings,
  ControllerMode,
  DecisionSnapshot,
  Hyperparameters,
  ModelStatus,
  PageId,
  PairedComparisonResult,
  QTableData,
  SavedModel,
  ScenarioConfig,
  SimulationMetrics,
  ThemeMode,
  TrainingEpisodeRecord,
} from './types/index';

export default function App() {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [customScenario, setCustomScenario] = useState<ScenarioConfig>(() => loadCustomScenario());
  const [activePage, setActivePage] = useState<PageId>('overview');
  const [showWelcome, setShowWelcome] = useState<boolean>(() => !loadWelcomeDismissed());

  // Selected scenario & live simulation controls
  const [selectedScenario, setSelectedScenario] = useState<ScenarioConfig>(() => {
    const s = loadSettings();
    const c = loadCustomScenario();
    return getScenarioById(s.defaultScenarioId, c);
  });
  const [controllerMode, setControllerMode] = useState<ControllerMode>('fixed');
  const [simSeed, setSimSeed] = useState<number>(() => loadSettings().defaultSeed);
  const [simDuration, setSimDuration] = useState<number>(() => loadSettings().defaultDuration);
  const [simSpeed, setSimSpeed] = useState<number>(() => loadSettings().defaultSpeed);
  const [simRunning, setSimRunning] = useState(false);
  const [latestSimMetrics, setLatestSimMetrics] = useState<SimulationMetrics | null>(null);
  const [latestSnapshot, setLatestSnapshot] = useState<DecisionSnapshot | null>(null);

  // Saved model & Q-Learning training state
  const initialModel = useRef<SavedModel | null>(loadSavedModel());
  const [qTable, setQTable] = useState<QTableData>(() =>
    initialModel.current ? cloneQTable(initialModel.current.qTable) : createEmptyQTable()
  );
  const [modelStatus, setModelStatus] = useState<ModelStatus>(() =>
    initialModel.current ? 'loaded' : 'untrained'
  );
  const [savedModelName, setSavedModelName] = useState<string>(() =>
    initialModel.current ? initialModel.current.name : 'Untrained Q-Table'
  );
  const [hyperparameters, setHyperparameters] = useState<Hyperparameters>(() =>
    initialModel.current
      ? { ...initialModel.current.hyperparameters }
      : { ...loadSettings().defaultHyperparameters }
  );
  const [trainingHistory, setTrainingHistory] = useState<TrainingEpisodeRecord[]>(() =>
    initialModel.current ? [...initialModel.current.history] : []
  );
  const [currentEpisode, setCurrentEpisode] = useState<number>(() =>
    initialModel.current ? initialModel.current.episodesCompleted : 0
  );
  const [currentEpsilon, setCurrentEpsilon] = useState<number>(() =>
    initialModel.current
      ? initialModel.current.finalEpsilon
      : loadSettings().defaultHyperparameters.initialEpsilon
  );
  const [exploredStates, setExploredStates] = useState<number>(() =>
    initialModel.current ? initialModel.current.exploredStates : 0
  );
  const [explorationTotal, setExplorationTotal] = useState<number>(() =>
    initialModel.current ? initialModel.current.explorationTotal : 0
  );
  const [exploitationTotal, setExploitationTotal] = useState<number>(() =>
    initialModel.current ? initialModel.current.exploitationTotal : 0
  );
  const [elapsedMs, setElapsedMs] = useState(0);

  // Experiment history & active comparison
  const [experiments, setExperiments] = useState<PairedComparisonResult[]>(() => loadExperiments());
  const [activeComparison, setActiveComparison] = useState<PairedComparisonResult | null>(
    () => loadExperiments()[0] ?? null
  );

  // AI Traffic Analyst state
  const [analystExpId, setAnalystExpId] = useState<string | null>(
    () => loadExperiments()[0]?.id ?? null
  );
  const [analystMessages, setAnalystMessages] = useState<AnalystMessage[]>([]);
  const [pendingAnalystAction, setPendingAnalystAction] = useState<{
    type: AnalystActionType;
    snapshot?: DecisionSnapshot;
  } | null>(null);

  const workerRef = useRef<Worker | null>(null);

  // Sync theme & reduced motion classes on document root
  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('dark', 'bw');
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else if (settings.theme === 'bw') {
      root.classList.add('bw');
    }
    if (settings.reducedMotion) {
      root.classList.add('reduced-motion');
    } else {
      root.classList.remove('reduced-motion');
    }
  }, [settings.theme, settings.reducedMotion]);

  // Clean up training worker on unmount
  useEffect(() => {
    return () => {
      if (workerRef.current) {
        workerRef.current.terminate();
        workerRef.current = null;
      }
    };
  }, []);

  const persistCurrentModel = (
    table: QTableData,
    hist: TrainingEpisodeRecord[],
    eps: number,
    epsCount: number,
    explored: number,
    expTotal: number,
    exploTotal: number,
    nameOverride?: string,
    scenarioOverride?: ScenarioConfig,
    hpOverride?: Hyperparameters
  ): boolean => {
    const targetScenario = scenarioOverride ?? selectedScenario;
    const targetHp = hpOverride ?? hyperparameters;
    const model: SavedModel = {
      id: `model-${Date.now()}`,
      name: nameOverride ?? `${targetScenario.shortLabel} (${epsCount} ep)`,
      savedAt: new Date().toISOString(),
      scenarioId: targetScenario.id,
      scenarioName: targetScenario.name,
      hyperparameters: { ...targetHp },
      rewardConfig: { ...settings.rewardConfig },
      qTable: cloneQTable(table),
      episodesCompleted: epsCount,
      exploredStates: explored,
      finalEpsilon: eps,
      history: hist,
      explorationTotal: expTotal,
      exploitationTotal: exploTotal,
    };
    const ok = saveModel(model);
    if (ok) {
      setSavedModelName(model.name);
    }
    return ok;
  };

  const handleStartTraining = (scenario: ScenarioConfig, hp: Hyperparameters) => {
    if (workerRef.current) {
      workerRef.current.terminate();
      workerRef.current = null;
    }

    setTrainingHistory([]);
    setCurrentEpisode(0);
    setCurrentEpsilon(hp.initialEpsilon);
    setExploredStates(0);
    setExplorationTotal(0);
    setExploitationTotal(0);
    setElapsedMs(0);
    setQTable(createEmptyQTable());
    setModelStatus('training');

    const worker = new Worker(
      new URL('./workers/trainingWorker.ts', import.meta.url),
      { type: 'module' }
    );
    workerRef.current = worker;

    let accumulatedHistory: TrainingEpisodeRecord[] = [];

    worker.onmessage = (event: MessageEvent) => {
      const data = event.data;
      if (data.type === 'progress') {
        accumulatedHistory = [...accumulatedHistory, ...data.records];
        setTrainingHistory(accumulatedHistory);
        setCurrentEpisode(data.currentEpisode);
        setCurrentEpsilon(data.epsilon);
        setExploredStates(data.exploredStates);
        setExplorationTotal(data.explorationTotal);
        setExploitationTotal(data.exploitationTotal);
        setQTable(data.qTable);
        setElapsedMs(data.elapsedMs);
      } else if (data.type === 'complete') {
        setQTable(data.qTable);
        setCurrentEpisode(data.episodesCompleted);
        setCurrentEpsilon(data.finalEpsilon);
        setExploredStates(data.exploredStates);
        setExplorationTotal(data.explorationTotal);
        setExploitationTotal(data.exploitationTotal);
        setElapsedMs(data.elapsedMs);
        setModelStatus('trained');
        setSavedModelName(`${scenario.shortLabel} (${data.episodesCompleted} ep)`);
        persistCurrentModel(
          data.qTable,
          accumulatedHistory,
          data.finalEpsilon,
          data.episodesCompleted,
          data.exploredStates,
          data.explorationTotal,
          data.exploitationTotal,
          `${scenario.shortLabel} (${data.episodesCompleted} ep)`,
          scenario,
          hp
        );
        worker.terminate();
        workerRef.current = null;
      } else if (data.type === 'stopped') {
        if (data.records?.length) {
          accumulatedHistory = [...accumulatedHistory, ...data.records];
          setTrainingHistory(accumulatedHistory);
        }
        setQTable(data.qTable);
        setCurrentEpisode(data.episodesCompleted);
        setCurrentEpsilon(data.finalEpsilon);
        setExploredStates(
          typeof data.exploredStates === 'number'
            ? data.exploredStates
            : Object.values(data.qTable as QTableData).filter((e) => e.visits > 0).length
        );
        setExplorationTotal(data.explorationTotal);
        setExploitationTotal(data.exploitationTotal);
        setElapsedMs(data.elapsedMs);
        setModelStatus(data.episodesCompleted > 0 ? 'trained' : 'untrained');
        worker.terminate();
        workerRef.current = null;
      }
    };

    worker.onerror = () => {
      setModelStatus('untrained');
      worker.terminate();
      workerRef.current = null;
    };

    worker.postMessage({
      type: 'start',
      scenario,
      hyperparameters: hp,
      rewardConfig: settings.rewardConfig,
      movingAvgWindow: settings.movingAvgWindow,
    });
  };

  const handlePauseTraining = () => {
    workerRef.current?.postMessage({ type: 'pause' });
    setModelStatus('paused');
  };

  const handleResumeTraining = () => {
    workerRef.current?.postMessage({ type: 'resume' });
    setModelStatus('training');
  };

  const handleStopTraining = () => {
    workerRef.current?.postMessage({ type: 'stop' });
  };

  const handleResetModel = () => {
    if (workerRef.current) {
      workerRef.current.terminate();
      workerRef.current = null;
    }
    setQTable(createEmptyQTable());
    setTrainingHistory([]);
    setCurrentEpisode(0);
    setCurrentEpsilon(hyperparameters.initialEpsilon);
    setExploredStates(0);
    setExplorationTotal(0);
    setExploitationTotal(0);
    setElapsedMs(0);
    setModelStatus('untrained');
    setSavedModelName('Untrained Q-Table');
  };

  const handleSaveModel = (): boolean => {
    return persistCurrentModel(
      qTable,
      trainingHistory,
      currentEpsilon,
      currentEpisode,
      exploredStates,
      explorationTotal,
      exploitationTotal
    );
  };

  const handleLoadSavedModel = (): boolean => {
    const m = loadSavedModel();
    if (!m) return false;
    setQTable(cloneQTable(m.qTable));
    setTrainingHistory([...m.history]);
    setHyperparameters({ ...m.hyperparameters });
    setCurrentEpisode(m.episodesCompleted);
    setCurrentEpsilon(m.finalEpsilon);
    setExploredStates(m.exploredStates);
    setExplorationTotal(m.explorationTotal);
    setExploitationTotal(m.exploitationTotal);
    setSavedModelName(m.name);
    setModelStatus('loaded');
    return true;
  };

  const handleImportQTable = (imported: QTableData, sourceName: string) => {
    const explored = Object.values(imported).filter((v) => v.visits > 0).length;
    setQTable(imported);
    setExploredStates(explored);
    setModelStatus('loaded');
    setSavedModelName(`Imported (${sourceName})`);
  };

  const handleSaveExperiment = (res: PairedComparisonResult) => {
    setExperiments((prev) => {
      const exists = prev.some((e) => e.id === res.id);
      const next = exists ? prev.map((e) => (e.id === res.id ? res : e)) : [res, ...prev];
      saveExperiments(next);
      return next;
    });
    setAnalystExpId(res.id);
  };

  const handleSaveSettings = (next: AppSettings) => {
    setSettings(next);
    saveSettings(next);
  };

  const handleChangeTheme = (theme: ThemeMode) => {
    setSettings((prev) => {
      const next = { ...prev, theme };
      saveSettings(next);
      return next;
    });
  };

  return (
    <AppShell
      activePage={activePage}
      onNavigate={setActivePage}
      simRunning={simRunning}
      controllerMode={controllerMode}
      modelStatus={modelStatus}
      theme={settings.theme}
      onChangeTheme={handleChangeTheme}
    >
      {activePage === 'overview' && (
        <OverviewPage
          onNavigate={setActivePage}
          onOpenExperiment={(exp) => {
            setActiveComparison(exp);
            setActivePage('comparison');
          }}
          experiments={experiments}
          latestSimMetrics={latestSimMetrics}
          modelStatus={modelStatus}
          episodesCompleted={currentEpisode}
          exploredStates={exploredStates}
          showWelcome={showWelcome}
          onDismissWelcome={() => {
            setShowWelcome(false);
            saveWelcomeDismissed(true);
          }}
          onStartDemoPath={() => setActivePage('training')}
        />
      )}

      {activePage === 'simulation' && (
        <LiveSimulationPage
          scenario={selectedScenario}
          customScenario={customScenario}
          onSelectScenario={setSelectedScenario}
          controllerMode={controllerMode}
          onChangeControllerMode={setControllerMode}
          qTable={qTable}
          modelStatus={modelStatus}
          seed={simSeed}
          onChangeSeed={setSimSeed}
          duration={simDuration}
          onChangeDuration={setSimDuration}
          speed={simSpeed}
          onChangeSpeed={setSimSpeed}
          theme={settings.theme}
          rewardConfig={settings.rewardConfig}
          onMetricsUpdate={(m, snap) => {
            setLatestSimMetrics(m);
            if (snap) setLatestSnapshot(snap);
          }}
          onRunningChange={setSimRunning}
          onExplainCurrentDecision={(snap) => {
            setLatestSnapshot(snap);
            setPendingAnalystAction({ type: 'explain-decision', snapshot: snap });
            setActivePage('analyst');
          }}
          onGoToTraining={() => setActivePage('training')}
        />
      )}

      {activePage === 'training' && (
        <TrainingLabPage
          scenario={selectedScenario}
          customScenario={customScenario}
          onSelectScenario={setSelectedScenario}
          hyperparameters={hyperparameters}
          onChangeHyperparameters={setHyperparameters}
          movingAvgWindow={settings.movingAvgWindow}
          showGridOnCharts={settings.showGridOnCharts}
          qTable={qTable}
          history={trainingHistory}
          modelStatus={modelStatus}
          currentEpisode={currentEpisode}
          currentEpsilon={currentEpsilon}
          exploredStates={exploredStates}
          explorationTotal={explorationTotal}
          exploitationTotal={exploitationTotal}
          elapsedMs={elapsedMs}
          onStartTraining={handleStartTraining}
          onPauseTraining={handlePauseTraining}
          onResumeTraining={handleResumeTraining}
          onStopTraining={handleStopTraining}
          onResetModel={handleResetModel}
          onSaveModel={handleSaveModel}
          onLoadSavedModel={handleLoadSavedModel}
          onImportQTable={handleImportQTable}
        />
      )}

      {activePage === 'comparison' && (
        <ComparisonPage
          scenario={selectedScenario}
          customScenario={customScenario}
          onSelectScenario={setSelectedScenario}
          qTable={qTable}
          modelStatus={modelStatus}
          episodesCompleted={currentEpisode}
          exploredStates={exploredStates}
          savedModelName={savedModelName}
          defaultEvalEpisodes={settings.defaultEvalEpisodes}
          showGridOnCharts={settings.showGridOnCharts}
          rewardConfig={settings.rewardConfig}
          theme={settings.theme}
          activeResult={activeComparison}
          onResultChange={setActiveComparison}
          onSaveExperiment={handleSaveExperiment}
          onAnalyzeResult={(res) => {
            handleSaveExperiment(res);
            setAnalystExpId(res.id);
            setPendingAnalystAction({ type: 'compare-controllers' });
            setActivePage('analyst');
          }}
          onGoToTraining={() => setActivePage('training')}
        />
      )}

      {activePage === 'scenarios' && (
        <ScenariosPage
          selectedScenarioId={selectedScenario.id}
          customScenario={customScenario}
          onUpdateCustomScenario={(sc) => {
            setCustomScenario(sc);
            saveCustomScenario(sc);
          }}
          onSelectScenario={(sc) => setSelectedScenario(sc)}
          onRunScenario={(sc) => {
            setSelectedScenario(sc);
            setSimDuration(sc.duration);
            setActivePage('simulation');
          }}
        />
      )}

      {activePage === 'analyst' && (
        <AnalystPage
          experiments={experiments}
          selectedExperimentId={analystExpId}
          onSelectExperimentId={setAnalystExpId}
          latestSnapshot={latestSnapshot}
          latestSimMetrics={latestSimMetrics}
          activeScenario={selectedScenario}
          messages={analystMessages}
          onMessagesChange={setAnalystMessages}
          pendingAction={pendingAnalystAction}
          onClearPendingAction={() => setPendingAnalystAction(null)}
        />
      )}

      {activePage === 'history' && (
        <HistoryPage
          experiments={experiments}
          onOpenExperiment={(exp) => {
            setActiveComparison(exp);
            setActivePage('comparison');
          }}
          onAnalyzeExperiment={(exp) => {
            setAnalystExpId(exp.id);
            setPendingAnalystAction({ type: 'compare-controllers' });
            setActivePage('analyst');
          }}
          onRenameExperiment={(id, name) => {
            setExperiments((prev) => {
              const next = prev.map((e) => (e.id === id ? { ...e, name } : e));
              saveExperiments(next);
              return next;
            });
            setActiveComparison((prev) => (prev && prev.id === id ? { ...prev, name } : prev));
          }}
          onDeleteExperiment={(id) => {
            setExperiments((prev) => {
              const next = prev.filter((e) => e.id !== id);
              saveExperiments(next);
              return next;
            });
            if (activeComparison?.id === id) setActiveComparison(null);
            if (analystExpId === id) setAnalystExpId(null);
          }}
          onClearAll={() => {
            clearExperiments();
            setExperiments([]);
            setActiveComparison(null);
            setAnalystExpId(null);
          }}
        />
      )}

      {activePage === 'how-it-works' && <HowItWorksPage />}

      {activePage === 'settings' && (
        <SettingsPage
          settings={settings}
          onSaveSettings={handleSaveSettings}
          onChangeTheme={handleChangeTheme}
          onClearModel={() => {
            clearSavedModel();
            handleResetModel();
          }}
          onClearExperiments={() => {
            clearExperiments();
            setExperiments([]);
            setActiveComparison(null);
            setAnalystExpId(null);
          }}
          onClearTrainingHistory={() => setTrainingHistory([])}
        />
      )}
    </AppShell>
  );
}
