export function Logo({ className }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 font-display text-lg font-semibold ${className ?? ""}`}>
      <svg viewBox="0 0 64 64" className="size-8" aria-hidden="true">
        <rect width="64" height="64" rx="16" className="fill-glass-strong" />
        <circle cx="32" cy="32" r="20" fill="none" className="stroke-primary" strokeWidth="4" />
        <path d="M41 23 35.5 35.5 23 41l5.5-12.5z" className="fill-coral" />
      </svg>
      Class Tracker
    </span>
  );
}
