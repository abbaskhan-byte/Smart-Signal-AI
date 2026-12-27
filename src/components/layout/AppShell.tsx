import { useEffect, useState, type ReactNode } from 'react';
import {
  Activity,
  BookOpen,
  BrainCircuit,
  Contrast,
  GitCompare,
  History,
  LayoutDashboard,
  Layers,
  Menu,
  Moon,
  Play,
  Settings,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import type { ControllerMode, ModelStatus, PageId, ThemeMode } from '../../types/index';
import { BrandMark } from '../common/BrandMark';

interface AppShellProps {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  simRunning: boolean;
  controllerMode: ControllerMode;
  modelStatus: ModelStatus;
  theme: ThemeMode;
  onChangeTheme: (theme: ThemeMode) => void;
  children: ReactNode;
}

const NAV_GROUPS: Array<{
  heading: string;
  items: Array<{ id: PageId; label: string; icon: typeof LayoutDashboard }>;
}> = [
  {
    heading: 'Operations',
    items: [
      { id: 'overview', label: 'Overview', icon: LayoutDashboard },
      { id: 'simulation', label: 'Live Simulation', icon: Activity },
      { id: 'scenarios', label: 'Traffic Scenarios', icon: Layers },
    ],
  },
  {
    heading: 'Intelligence & Evaluation',
    items: [
      { id: 'training', label: 'AI Training Lab', icon: BrainCircuit },
      { id: 'comparison', label: 'AI vs Fixed Timer', icon: GitCompare },
      { id: 'analyst', label: 'AI Traffic Analyst', icon: Sparkles },
    ],
  },
  {
    heading: 'Records & Guide',
    items: [
      { id: 'history', label: 'Experiment History', icon: History },
      { id: 'how-it-works', label: 'How It Works', icon: BookOpen },
    ],
  },
];

const PAGE_TITLES: Record<PageId, string> = {
  overview: 'Overview',
  simulation: 'Live Simulation',
  training: 'AI Training Lab',
  comparison: 'AI vs Fixed Timer',
  scenarios: 'Traffic Scenarios',
  analyst: 'AI Traffic Analyst',
  history: 'Experiment History',
  'how-it-works': 'How It Works',
  settings: 'Settings',
};

export function AppShell({
  activePage,
  onNavigate,
  simRunning,
  controllerMode,
  modelStatus,
  theme,
  onChangeTheme,
  children,
}: AppShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen]);

  const handleNav = (page: PageId) => {
    onNavigate(page);
    setMobileOpen(false);
  };

  const controllerLabel = controllerMode === 'qlearning' ? 'Q-Learning AI' : 'Fixed Timer';
  const modelLabel =
    modelStatus === 'trained'
      ? 'Model trained'
      : modelStatus === 'loaded'
        ? 'Model loaded'
        : modelStatus === 'training'
          ? 'Training active'
          : modelStatus === 'paused'
            ? 'Training paused'
            : 'Model untrained';

  const sidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-2 px-4 h-16 border-b border-slate-200/80 dark:border-white/[0.07]">
        <button
          type="button"
          onClick={() => handleNav('overview')}
          className="flex items-center gap-2.5 min-w-0 overflow-hidden text-left group rounded-lg focus-visible:outline-teal-400"
        >
          <span className="shrink-0">
            <BrandMark size={30} />
          </span>
          <div className="min-w-0">
            <div className="font-display text-[13.5px] font-bold tracking-tight text-slate-900 dark:text-slate-100 truncate leading-tight">
              SmartSignal AI
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate leading-tight mt-0.5">
              Traffic Control Platform
            </div>
          </div>
        </button>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation menu"
          className="lg:hidden shrink-0 p-2 rounded-lg text-slate-500 hover:bg-slate-200 dark:hover:bg-white/[0.06] transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Main navigation">
        {NAV_GROUPS.map((group) => (
          <div key={group.heading} className="space-y-1">
            <div className="px-3 pb-1 text-[11px] font-medium text-slate-400 dark:text-slate-500">
              {group.heading}
            </div>
            {group.items.map((item) => {
              const Icon = item.icon;
              const active = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNav(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 lg:py-2 text-[13px] font-medium rounded-lg border transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-teal-500/10 border-teal-500/20 text-teal-700 dark:text-[#2DD4BF]'
                      : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/[0.04]'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      active
                        ? item.id === 'analyst'
                          ? 'text-violet-600 dark:text-[#A78BFA]'
                          : 'text-teal-600 dark:text-[#2DD4BF]'
                        : ''
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="border-t border-slate-200/80 dark:border-white/[0.07] p-3 space-y-2.5">
        <button
          type="button"
          onClick={() => handleNav('settings')}
          aria-current={activePage === 'settings' ? 'page' : undefined}
          className={`w-full flex items-center gap-3 px-3 py-2.5 lg:py-2 text-[13px] font-medium rounded-lg border transition-colors whitespace-nowrap ${
            activePage === 'settings'
              ? 'bg-teal-500/10 border-teal-500/20 text-teal-700 dark:text-[#2DD4BF]'
              : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/[0.04]'
          }`}
        >
          <Settings className="w-4 h-4 shrink-0" />
          <span>Settings</span>
        </button>

        <div className="px-3 pt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-500">
          Educational simulation only. Not certified for real-world traffic control.
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F5F7FA] dark:bg-[#070D16] text-slate-900 dark:text-[#F1F5F9]">
      {/* Desktop sidebar */}
      <aside className="hidden lg:block w-60 xl:w-64 shrink-0 border-r border-slate-200/80 dark:border-white/[0.07] bg-white dark:bg-[#0B131F] sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <button
            type="button"
            aria-label="Close menu backdrop"
            className="fixed inset-0 z-0 bg-black/65"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="ss-drawer-in relative z-10 w-72 max-w-[86vw] bg-white dark:bg-[#0B131F] border-r border-slate-200/80 dark:border-white/[0.08] h-full shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main content area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 border-b border-slate-200/80 dark:border-white/[0.07] bg-white/90 dark:bg-[#070D16]/88 backdrop-blur-md">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-[15px] sm:text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100 truncate">
              {PAGE_TITLES[activePage]}
            </h1>
            <div className="hidden md:flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 pl-3 border-l border-slate-200 dark:border-white/[0.1] whitespace-nowrap">
              <span>{simRunning ? 'Running' : 'Paused'}</span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
              <span
                className={
                  controllerMode === 'qlearning'
                    ? 'text-teal-700 dark:text-[#2DD4BF] font-medium'
                    : 'text-slate-600 dark:text-slate-300 font-medium'
                }
              >
                {controllerLabel}
              </span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
              <span>{modelLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div
              role="group"
              aria-label="Color theme"
              className="inline-flex items-center p-0.5 rounded-lg border border-slate-200 dark:border-white/[0.1] bg-slate-100/90 dark:bg-[#0B131F]"
            >
              {(
                [
                  { id: 'dark', label: 'Dark', title: 'Dark theme', icon: Moon },
                  { id: 'light', label: 'Light', title: 'Light theme', icon: Sun },
                  { id: 'bw', label: 'B&W', title: 'Black & White theme', icon: Contrast },
                ] as const
              ).map(({ id, label, title, icon: Icon }) => {
                const active = theme === id;
                return (
                  <button
                    key={id}
                    type="button"
                    title={title}
                    aria-label={title}
                    aria-pressed={active}
                    onClick={() => onChangeTheme(id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-white dark:bg-[#172638] text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="hidden sm:inline">{label}</span>
                  </button>
                );
              })}
            </div>
            {activePage !== 'simulation' && (
              <button
                type="button"
                onClick={() => handleNav('simulation')}
                className="ss-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-[13px] font-semibold rounded-lg whitespace-nowrap shrink-0"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span className="hidden sm:inline">Launch Simulation</span>
                <span className="sm:hidden">Simulate</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-7 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
