import Link from "next/link";

/** Water-drop mark with a clean sweep through it: "Xperts", the pressure-washing company. */
export function LogoMark({ className = "size-8" }: { className?: string }) {
  return (
    <span className={`relative inline-flex items-center justify-center rounded-xl bg-[linear-gradient(145deg,#3b82f6,#1d4ed8_60%,#4f46e5)] text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.35),0_6px_14px_-6px_rgb(29_78_216/0.7)] ${className}`}>
      <svg viewBox="0 0 24 24" className="size-[58%]" aria-hidden="true">
        <path d="M12 2.5c3.6 4.3 6.5 7.9 6.5 11.4a6.5 6.5 0 0 1-13 0C5.5 10.4 8.4 6.8 12 2.5Z" fill="white" fillOpacity="0.95" />
        <path d="M8.2 15.6c1.9 1.2 5.2 1.3 7.6-.9" stroke="#1d4ed8" strokeWidth="1.8" strokeLinecap="round" fill="none" />
      </svg>
    </span>
  );
}

export function Logo({ compact }: { compact?: boolean }) {
  return (
    <Link href="/" className="flex min-h-11 items-center gap-2 rounded-lg" aria-label="Xperts home">
      <LogoMark />
      {!compact && <span className="text-lg font-bold tracking-tight text-ink-900">Xperts</span>}
    </Link>
  );
}
