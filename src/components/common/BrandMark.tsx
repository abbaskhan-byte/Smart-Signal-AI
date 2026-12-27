interface BrandMarkProps {
  size?: number;
}

export function BrandMark({ size = 32 }: BrandMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="36" height="36" rx="9" fill="#0B131F" stroke="#22364B" strokeWidth="1.2" />
      <rect x="14.5" y="4" width="7" height="28" rx="1" fill="#152436" />
      <rect x="4" y="14.5" width="28" height="7" rx="1" fill="#152436" />
      <line x1="18" y1="6" x2="18" y2="11.5" stroke="#14B8A6" strokeWidth="1.4" strokeLinecap="round" strokeDasharray="2 2.2" />
      <line x1="18" y1="24.5" x2="18" y2="30" stroke="#14B8A6" strokeWidth="1.4" strokeLinecap="round" strokeDasharray="2 2.2" />
      <rect x="12.75" y="12.75" width="10.5" height="10.5" rx="2.75" fill="#070D16" stroke="#2DD4BF" strokeWidth="1.25" />
      <circle cx="18" cy="15.5" r="1.35" fill="#EF4444" />
      <circle cx="18" cy="18" r="1.35" fill="#FACC15" />
      <circle cx="18" cy="20.5" r="1.35" fill="#22C55E" />
    </svg>
  );
}
