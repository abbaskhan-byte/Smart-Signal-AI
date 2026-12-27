interface ChartTooltipPayloadItem {
  name?: string;
  value?: number | string | null;
  color?: string;
  dataKey?: string;
}

interface ChartTooltipProps {
  active?: boolean;
  label?: string | number;
  payload?: ChartTooltipPayloadItem[];
  labelFormatter?: (label: string | number) => string;
  valueFormatter?: (value: number, name: string) => string;
}

export function ChartTooltip({
  active,
  label,
  payload,
  labelFormatter,
  valueFormatter,
}: ChartTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;

  const formattedLabel =
    label !== undefined && label !== null
      ? labelFormatter
        ? labelFormatter(label)
        : String(label)
      : '';

  return (
    <div className="rounded-lg border border-slate-200 dark:border-white/[0.14] bg-white/95 dark:bg-[#0B1420]/95 backdrop-blur-sm px-3 py-2 shadow-xl text-xs">
      {formattedLabel && (
        <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 mb-1.5 pb-1 border-b border-slate-100 dark:border-white/[0.08]">
          {formattedLabel}
        </div>
      )}
      <div className="space-y-1">
        {payload.map((entry, idx) => {
          if (entry.value === null || entry.value === undefined) return null;
          const name = String(entry.name ?? entry.dataKey ?? 'Value');
          const numeric = typeof entry.value === 'number' ? entry.value : Number(entry.value);
          const display = Number.isFinite(numeric)
            ? valueFormatter
              ? valueFormatter(numeric, name)
              : numeric.toFixed(Math.abs(numeric) >= 100 || Number.isInteger(numeric) ? 0 : 2)
            : String(entry.value);

          return (
            <div key={`${name}-${idx}`} className="flex items-center justify-between gap-4">
              <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: entry.color || '#14B8A6' }}
                  aria-hidden="true"
                />
                <span>{name}</span>
              </span>
              <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                {display}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
