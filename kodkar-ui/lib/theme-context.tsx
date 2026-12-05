"use client";

import { createContext, useCallback, useContext, useSyncExternalStore, type ReactNode } from "react";

export type Theme = "dark" | "light";

const STORAGE_KEY = "kodkar-theme";

/**
 * Runs in `<head>` before the first paint. It has to be a string rather than a
 * React component because the whole point is that it executes before React
 * exists — otherwise everyone who chose light sees a dark frame first.
 *
 * With nothing stored it follows the OS. `data-theme` on <html> is the single
 * switch the stylesheet reads, and `colorScheme` keeps form controls, caret
 * colours and native scrollbars in step with it.
 */
export const THEME_BOOT_SCRIPT = `(function(){try{
var s=localStorage.getItem(${JSON.stringify(STORAGE_KEY)});
var t=(s==="light"||s==="dark")?s:(window.matchMedia("(prefers-color-scheme: light)").matches?"light":"dark");
document.documentElement.dataset.theme=t;
document.documentElement.style.colorScheme=t;
}catch(e){}})();`;

/* ───────────────────────────────────────────────────────────────────────────
   The DOM is the store.

   `data-theme` is already the source of truth — the boot script writes it
   before React exists, and the stylesheet reads it. Mirroring that into React
   state would mean two truths that can disagree, so instead the attribute is
   treated as an external store and subscribed to. React then handles the
   server/client difference itself: it hydrates against `getServerSnapshot`
   (always dark, matching the server-rendered markup) and re-renders with the
   real value immediately after.
   ─────────────────────────────────────────────────────────────────────────── */

const listeners = new Set<() => void>();
let mediaQuery: MediaQueryList | null = null;

function notify() {
  for (const l of listeners) l();
}

function storedPreference(): Theme | null {
  try {
    const s = localStorage.getItem(STORAGE_KEY);
    return s === "light" || s === "dark" ? s : null;
  } catch {
    return null;
  }
}

function write(next: Theme) {
  document.documentElement.dataset.theme = next;
  document.documentElement.style.colorScheme = next;
  notify();
}

/** Keeps following the OS for as long as the visitor has not chosen explicitly. */
function onSystemChange(e: MediaQueryListEvent) {
  if (storedPreference()) return;
  write(e.matches ? "light" : "dark");
}

function subscribe(onStoreChange: () => void) {
  listeners.add(onStoreChange);
  if (!mediaQuery) {
    mediaQuery = window.matchMedia("(prefers-color-scheme: light)");
    mediaQuery.addEventListener("change", onSystemChange);
  }
  return () => {
    listeners.delete(onStoreChange);
  };
}

function getSnapshot(): Theme {
  return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}

function getServerSnapshot(): Theme {
  return "dark";
}

interface ThemeContextValue {
  theme: Theme;
  setTheme: (next: Theme) => void;
  toggle: () => void;
  /** The Monaco theme registered for the current appearance. */
  monacoTheme: string;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: "dark",
  setTheme: () => {},
  toggle: () => {},
  monacoTheme: "kodkar-dark",
});

export function ThemeProvider({ children }: { children: ReactNode }) {
  const theme = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const setTheme = useCallback((next: Theme) => {
    write(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Private browsing or blocked storage — the choice just won't persist.
    }
  }, []);

  const toggle = useCallback(() => {
    setTheme(getSnapshot() === "dark" ? "light" : "dark");
  }, [setTheme]);

  return (
    <ThemeContext.Provider
      value={{
        theme,
        setTheme,
        toggle,
        monacoTheme: theme === "dark" ? "kodkar-dark" : "kodkar-light",
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
