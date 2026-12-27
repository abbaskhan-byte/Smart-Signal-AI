import { useState } from 'react';
import { HelpCircle } from 'lucide-react';

interface InfoTooltipProps {
  label: string;
  content: string;
}

export function InfoTooltip({ label, content }: InfoTooltipProps) {
  const [open, setOpen] = useState(false);

  return (
    <span className="relative inline-flex items-center align-middle ml-1.5">
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={() => setOpen((v) => !v)}
        className="text-slate-400 hover:text-teal-600 dark:hover:text-[#2DD4BF] transition-colors focus-visible:outline-teal-400 rounded-full p-0.5 -m-0.5"
      >
        <HelpCircle className="w-3.5 h-3.5" />
      </button>
      {open && (
        <span
          role="tooltip"
          className="ss-tooltip-in absolute bottom-full left-1/2 -translate-x-1/2 mb-2.5 w-64 z-50 px-3 py-2.5 text-[11.5px] leading-relaxed font-normal text-left rounded-lg bg-slate-900 dark:bg-[#0B1522] text-slate-100 border border-slate-700 dark:border-white/[0.14] shadow-xl pointer-events-none"
        >
          {content}
        </span>
      )}
    </span>
  );
}
