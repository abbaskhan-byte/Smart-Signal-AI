import type { LucideIcon } from 'lucide-react';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  compact?: boolean;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
  compact = false,
}: EmptyStateProps) {
  return (
    <div
      className={`flex flex-col items-center justify-center text-center ${
        compact ? 'py-7 px-4 space-y-2' : 'py-12 px-6 space-y-3'
      }`}
    >
      <div
        className={`rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-white/[0.03] flex items-center justify-center text-slate-400 dark:text-slate-500 ${
          compact ? 'w-9 h-9' : 'w-11 h-11'
        }`}
      >
        <Icon className={compact ? 'w-4 h-4' : 'w-5 h-5'} />
      </div>
      <div className="space-y-1 max-w-md">
        <div className={`${compact ? 'text-xs' : 'text-sm'} font-medium text-slate-800 dark:text-slate-200`}>
          {title}
        </div>
        <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">{description}</p>
      </div>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="ss-btn-secondary mt-1 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
