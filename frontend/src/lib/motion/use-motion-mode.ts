"use client";

import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

const REDUCE_MOTION_KEY = "proofroom:reduce-motion";
const THEME_KEY = "proofroom:theme";

export type ThemeMode = "light" | "dark";

interface PreferencesContextValue {
  reducedMotion: boolean;
  systemReducedMotion: boolean;
  userReducedMotion: boolean | null;
  motionRevision: number;
  setUserReducedMotion: (next: boolean) => void;
  toggleReducedMotion: () => void;
  theme: ThemeMode;
  toggleTheme: () => void;
}

const PreferencesContext = createContext<PreferencesContextValue | null>(null);

function readStorage(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota or private browsing errors.
  }
}

function subscribeReducedMotionMedia(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", callback);
  return () => mq.removeEventListener("change", callback);
}

function getSystemReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

const storageListeners = new Set<() => void>();
function emitStorageChange() {
  storageListeners.forEach((l) => l());
}
function subscribeStorage(callback: () => void): () => void {
  storageListeners.add(callback);
  return () => {
    storageListeners.delete(callback);
  };
}

function getStoredMotionPref(): boolean | null {
  const raw = readStorage(REDUCE_MOTION_KEY);
  if (raw === "true") return true;
  if (raw === "false") return false;
  return null;
}

function getStoredThemePref(): ThemeMode {
  return readStorage(THEME_KEY) === "light" ? "light" : "dark";
}

export function MotionPreferencesProvider({ children }: { children: ReactNode }) {
  const systemReducedMotion = useSyncExternalStore(
    subscribeReducedMotionMedia,
    getSystemReducedMotion,
    () => false,
  );
  const userReducedMotion = useSyncExternalStore(
    subscribeStorage,
    getStoredMotionPref,
    () => null,
  );
  const theme = useSyncExternalStore(
    subscribeStorage,
    getStoredThemePref,
    () => "dark" as ThemeMode,
  );
  const [motionRevision, setMotionRevision] = useState(0);

  const reducedMotion = userReducedMotion !== null ? userReducedMotion : systemReducedMotion;

  useEffect(() => {
    document.documentElement.dataset.motion = reducedMotion ? "reduced" : "full";
  }, [reducedMotion]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const setUserReducedMotion = useCallback((next: boolean) => {
    writeStorage(REDUCE_MOTION_KEY, String(next));
    emitStorageChange();
    setMotionRevision((rev) => rev + 1);
  }, []);

  const toggleReducedMotion = useCallback(() => {
    setUserReducedMotion(!reducedMotion);
  }, [reducedMotion, setUserReducedMotion]);

  const toggleTheme = useCallback(() => {
    const next: ThemeMode = theme === "light" ? "dark" : "light";
    writeStorage(THEME_KEY, next);
    emitStorageChange();
  }, [theme]);

  const value = useMemo<PreferencesContextValue>(
    () => ({
      reducedMotion,
      systemReducedMotion,
      userReducedMotion,
      motionRevision,
      setUserReducedMotion,
      toggleReducedMotion,
      theme,
      toggleTheme,
    }),
    [
      reducedMotion,
      systemReducedMotion,
      userReducedMotion,
      motionRevision,
      setUserReducedMotion,
      toggleReducedMotion,
      theme,
      toggleTheme,
    ],
  );

  return createElement(PreferencesContext.Provider, { value }, children);
}

export function useMotionMode() {
  const ctx = useContext(PreferencesContext);
  if (!ctx) {
    throw new Error("useMotionMode must be used inside MotionPreferencesProvider");
  }
  return ctx;
}
