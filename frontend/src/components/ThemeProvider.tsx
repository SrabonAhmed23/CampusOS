"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";

export type ThemeMode = "light" | "dark" | "system";

interface ThemeContextValue {
  theme: ThemeMode;
  resolvedTheme: "light" | "dark";
  setTheme: (mode: ThemeMode) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: "system",
  resolvedTheme: "light",
  setTheme: () => {},
});

const STORAGE_KEY = "campusos_theme";

function applyThemeToDom(mode: ThemeMode): "light" | "dark" {
  if (typeof window === "undefined") return "light";
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const resolved: "light" | "dark" = mode === "system" ? (prefersDark ? "dark" : "light") : mode;
  const root = document.documentElement;
  root.classList.toggle("dark", resolved === "dark");
  root.setAttribute("data-theme", resolved);
  return resolved;
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>("system");
  const [resolvedTheme, setResolvedTheme] = useState<"light" | "dark">("light");

  useEffect(() => {
    const saved = (window.localStorage.getItem(STORAGE_KEY) as ThemeMode | null) || "system";
    const valid: ThemeMode = saved === "light" || saved === "dark" || saved === "system" ? saved : "system";
    setThemeState(valid);
    setResolvedTheme(applyThemeToDom(valid));

    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      const current = (window.localStorage.getItem(STORAGE_KEY) as ThemeMode | null) || "system";
      if (current === "system") {
        setResolvedTheme(applyThemeToDom("system"));
      }
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  function setTheme(mode: ThemeMode) {
    setThemeState(mode);
    try {
      window.localStorage.setItem(STORAGE_KEY, mode);
    } catch {}
    setResolvedTheme(applyThemeToDom(mode));
  }

  return (
    <ThemeContext.Provider value={{ theme, resolvedTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}

export function ThemeSwitcher({ compact = false }: { compact?: boolean }) {
  const { theme, setTheme } = useTheme();
  const options: { id: ThemeMode; label: string; icon: typeof Sun }[] = [
    { id: "light", label: "Light", icon: Sun },
    { id: "dark", label: "Dark", icon: Moon },
    { id: "system", label: "System", icon: Monitor },
  ];

  return (
    <div
      role="group"
      aria-label="Theme mode"
      className={`inline-flex items-center rounded-lg bg-white/[0.08] border border-white/12 p-0.5 ${
        compact ? "w-full justify-between" : ""
      }`}
    >
      {options.map((opt) => {
        const Icon = opt.icon;
        const active = theme === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => setTheme(opt.id)}
            title={`Switch to ${opt.label} theme`}
            aria-pressed={active}
            className={`inline-flex items-center justify-center gap-1 rounded-md transition font-semibold ${
              compact ? "flex-1 py-1.5 px-2 text-[11px]" : "p-1.5 text-[11px]"
            } ${
              active
                ? "bg-[#FFC900] text-[#08090B] shadow-sm"
                : "text-slate-300 hover:text-white hover:bg-white/[0.08]"
            }`}
          >
            <Icon className="w-3.5 h-3.5 shrink-0" />
            {compact && <span>{opt.label}</span>}
          </button>
        );
      })}
    </div>
  );
}
