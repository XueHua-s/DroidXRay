import { type ComponentChildren, createContext } from "preact";
import { useCallback, useContext, useEffect, useMemo, useState } from "preact/hooks";

/**
 * Deterministic 2-state (`"light" | "dark"`) theme controller.
 *
 * Invariant: Unpersisted first visits inherit OS `prefers-color-scheme` without
 * writing to `localStorage`; only explicit user toggles persist `droidxray.theme`.
 * Cross-module contract: `readInitialTheme()` and `applyResolvedTheme()` MUST match
 * the pre-hydration inline FOUC script in `web-console/index.html`.
 */
export type ThemeMode = "light" | "dark";
export type ResolvedTheme = ThemeMode;

const STORAGE_KEY = "droidxray.theme";

interface ThemeContextValue {
  mode: ThemeMode;
  resolved: ResolvedTheme;
  setMode: (mode: ThemeMode) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  mode: "light",
  resolved: "light",
  setMode: () => {},
});

function getSystemTheme(): ThemeMode {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return "light";
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function readInitialTheme(): ThemeMode {
  if (typeof window === "undefined") {
    return "light";
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === "light" || raw === "dark") {
      return raw;
    }
  } catch {
    // Ignore storage access failures in restricted environments.
  }
  return getSystemTheme();
}

function applyResolvedTheme(resolved: ResolvedTheme): void {
  if (typeof document === "undefined") {
    return;
  }
  const root = document.documentElement;
  root.classList.toggle("dark", resolved === "dark");
  root.style.colorScheme = resolved;
}

export function ThemeProvider({ children }: { children: ComponentChildren }) {
  const [mode, setModeState] = useState<ThemeMode>(() => {
    const initial = readInitialTheme();
    applyResolvedTheme(initial);
    return initial;
  });

  useEffect(() => {
    applyResolvedTheme(mode);
  }, [mode]);

  const setMode = useCallback((next: ThemeMode) => {
    setModeState(next);
    applyResolvedTheme(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignore persistence errors.
    }
  }, []);

  const value = useMemo(() => ({ mode, resolved: mode, setMode }), [mode, setMode]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
