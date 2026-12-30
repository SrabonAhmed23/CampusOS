"use client";

export type LoaderVariant =
  | "infinity"
  | "orbit"
  | "bouncing-dots"
  | "pulse-rings"
  | "indeterminate-bar"
  | "skeleton"
  | "equalizer"
  | "square-morph"
  | "dot-grid"
  | "gradient-ring"
  | "typing-dots"
  | "percent-bar";

interface CampusLoaderProps {
  variant?: LoaderVariant;
  label?: string;
  sublabel?: string;
  fullScreen?: boolean;
  percent?: number;
  className?: string;
}

export default function CampusLoader({
  variant = "orbit",
  label,
  sublabel,
  fullScreen = false,
  percent = 0,
  className = "",
}: CampusLoaderProps) {
  const visual = renderVariant(variant, percent, label);

  if (variant === "typing-dots") {
    return (
      <div className={`inline-flex items-center gap-2.5 ${className}`}>
        {visual}
        {label && <span className="text-xs font-medium text-slate-500">{label}</span>}
      </div>
    );
  }

  if (variant === "skeleton") {
    return (
      <div className={`${fullScreen ? "min-h-[60vh] max-w-5xl mx-auto p-6" : "w-full p-4"} space-y-4 ${className}`}>
        {label && (
          <div className="flex items-center gap-2.5 text-xs font-semibold text-slate-500">
            <span className="w-2 h-2 rounded-full bg-cyan-500 animate-pulse" />
            <span>{label}</span>
          </div>
        )}
        {visual}
      </div>
    );
  }

  if (variant === "percent-bar") {
    return (
      <div className={`w-full max-w-md mx-auto ${className}`}>
        {visual}
      </div>
    );
  }

  const content = (
    <div className={`flex flex-col items-center justify-center gap-3 text-center ${className}`}>
      {visual}
      {label && <p className="text-sm font-semibold text-navy-900 tracking-tight">{label}</p>}
      {sublabel && <p className="text-xs text-slate-500 max-w-xs">{sublabel}</p>}
    </div>
  );

  if (fullScreen) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white/90 backdrop-blur-xs border border-slate-200/80 shadow-sm rounded-2xl px-10 py-8">
          {content}
        </div>
      </div>
    );
  }

  return <div className="py-10 px-4 flex items-center justify-center">{content}</div>;
}

function renderVariant(variant: LoaderVariant, percent: number, label?: string) {
  switch (variant) {
    case "bouncing-dots":
      return (
        <div className="flex items-end gap-2 h-7" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className={`w-3 h-3 rounded-full ${
                i === 1 ? "bg-[#FFC900] shadow-[0_0_10px_rgba(255,201,0,0.55)]" : "bg-[#08090B] dark:bg-[#F9F9F9]"
              }`}
              style={{
                animation: "campusBounceDot 0.9s cubic-bezier(0.36, 0, 0.66, 1) infinite",
                animationDelay: `${i * 0.14}s`,
              }}
            />
          ))}
        </div>
      );

    case "pulse-rings":
      return (
        <div className="relative w-12 h-12 flex items-center justify-center" aria-hidden="true">
          <span
            className="absolute inset-0 rounded-full border-2 border-cyan-500/70"
            style={{ animation: "campusPulseRing 1.5s cubic-bezier(0.22, 1, 0.36, 1) infinite" }}
          />
          <span
            className="absolute inset-0 rounded-full border-2 border-indigo-500/60"
            style={{ animation: "campusPulseRing 1.5s cubic-bezier(0.22, 1, 0.36, 1) infinite 0.55s" }}
          />
          <span className="w-3.5 h-3.5 rounded-full bg-gradient-to-br from-cyan-400 to-navy-900 shadow-md" />
        </div>
      );

    case "indeterminate-bar":
      return (
        <div className="w-48 h-1.5 rounded-full bg-slate-200 overflow-hidden" aria-hidden="true">
          <div
            className="h-full w-2/5 rounded-full bg-gradient-to-r from-navy-900 via-cyan-500 to-indigo-600"
            style={{ animation: "campusIndeterminate 1.25s cubic-bezier(0.4, 0, 0.2, 1) infinite" }}
          />
        </div>
      );

    case "percent-bar": {
      const clamped = Math.max(0, Math.min(100, Math.round(percent)));
      return (
        <div className="w-full space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-slate-600">{label || "Processing..."}</span>
            <span className="font-bold text-navy-900 tabular-nums">{clamped}%</span>
          </div>
          <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-navy-900 via-indigo-600 to-cyan-400 transition-all duration-300 ease-out"
              style={{ width: `${Math.max(4, clamped)}%` }}
            />
          </div>
        </div>
      );
    }

    case "skeleton":
      return (
        <div className="space-y-3" aria-hidden="true">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full campus-shimmer shrink-0" />
                  <div className="flex-1 space-y-1.5">
                    <div className="h-3 w-3/4 rounded campus-shimmer" />
                    <div className="h-2.5 w-1/2 rounded campus-shimmer" />
                  </div>
                </div>
                <div className="h-2.5 w-full rounded campus-shimmer" />
                <div className="h-2.5 w-5/6 rounded campus-shimmer" />
              </div>
            ))}
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
            <div className="h-3.5 w-1/3 rounded campus-shimmer" />
            <div className="h-2.5 w-full rounded campus-shimmer" />
            <div className="h-2.5 w-11/12 rounded campus-shimmer" />
            <div className="h-2.5 w-2/3 rounded campus-shimmer" />
          </div>
        </div>
      );

    case "orbit":
      return (
        <div className="relative w-14 h-14 flex items-center justify-center" aria-hidden="true">
          <span className="w-3 h-3 rounded-full bg-navy-900 shadow-sm" />
          <div
            className="absolute w-8 h-8 rounded-full border border-slate-300/80"
            style={{ animation: "campusOrbitSpin 1.4s linear infinite" }}
          >
            <span className="absolute -top-1 left-1/2 -translate-x-1/2 w-2 h-2 rounded-full bg-cyan-500 shadow-[0_0_8px_rgba(6,182,212,0.8)]" />
          </div>
          <div
            className="absolute w-14 h-14 rounded-full border border-slate-200"
            style={{ animation: "campusOrbitSpin 2.3s linear infinite reverse" }}
          >
            <span className="absolute -top-1 left-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-indigo-600" />
          </div>
        </div>
      );

    case "equalizer":
      return (
        <div className="flex items-center gap-1.5 h-9" aria-hidden="true">
          {[0, 1, 2, 3, 4].map((i) => (
            <span
              key={i}
              className={`w-1.5 h-8 rounded-full ${
                i === 2 ? "bg-[#FFC900]" : i === 1 || i === 3 ? "bg-[#FFC900]/75" : "bg-[#08090B] dark:bg-[#F9F9F9]"
              }`}
              style={{
                animation: "campusEqBar 0.9s ease-in-out infinite",
                animationDelay: `${i * 0.12}s`,
              }}
            />
          ))}
        </div>
      );

    case "square-morph":
      return (
        <div className="w-11 h-11 flex items-center justify-center" aria-hidden="true">
          <div
            className="w-8 h-8 bg-gradient-to-br from-navy-900 via-indigo-600 to-cyan-400 shadow-md"
            style={{ animation: "campusSquareMorph 1.35s cubic-bezier(0.45, 0, 0.55, 1) infinite" }}
          />
        </div>
      );

    case "dot-grid":
      return (
        <div className="grid grid-cols-3 gap-1.5" aria-hidden="true">
          {[0, 1, 2, 1, 2, 3, 2, 3, 4].map((wave, idx) => (
            <span
              key={idx}
              className={`w-2.5 h-2.5 rounded-full ${idx === 4 ? "bg-cyan-500" : "bg-navy-900"}`}
              style={{
                animation: "campusDotGrid 1.2s ease-in-out infinite",
                animationDelay: `${wave * 0.12}s`,
              }}
            />
          ))}
        </div>
      );

    case "infinity":
      return (
        <svg viewBox="0 0 120 56" className="w-20 h-10" fill="none" aria-hidden="true">
          <path
            d="M32 28c0-11 8-18 16-18 12 0 16 18 24 18s16-7 16-18-8-18-16-18c-12 0-16 18-24 18s-16 7-16 18z"
            transform="translate(0 10)"
            stroke="#e2e8f0"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <path
            d="M32 28c0-11 8-18 16-18 12 0 16 18 24 18s16-7 16-18-8-18-16-18c-12 0-16 18-24 18s-16 7-16 18z"
            transform="translate(0 10)"
            stroke="url(#campusInfGrad)"
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray="68 172"
            style={{ animation: "campusInfinity 1.45s linear infinite" }}
          />
          <defs>
            <linearGradient id="campusInfGrad" x1="0" y1="0" x2="120" y2="56" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFC900" />
              <stop offset="55%" stopColor="#F59E0B" />
              <stop offset="100%" stopColor="#08090B" />
            </linearGradient>
          </defs>
        </svg>
      );

    case "gradient-ring":
      return (
        <div
          className="w-11 h-11 rounded-full p-[3px]"
          style={{
            background: "conic-gradient(from 0deg, #06b6d4, #4f46e5, #0b1854, transparent 78%)",
            animation: "campusOrbitSpin 0.9s linear infinite",
          }}
          aria-hidden="true"
        >
          <div className="w-full h-full rounded-full bg-white" />
        </div>
      );

    case "typing-dots":
      return (
        <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-slate-100 border border-slate-200" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className="w-1.5 h-1.5 rounded-full bg-indigo-600"
              style={{
                animation: "campusTypingDot 1s ease-in-out infinite",
                animationDelay: `${i * 0.16}s`,
              }}
            />
          ))}
        </span>
      );
  }
}
