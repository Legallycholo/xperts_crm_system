"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

type ShellValue = {
  drawerOpen: boolean;
  openDrawer: () => void;
  closeDrawer: () => void;
  /** Desktop sidebar collapsed to an icon rail. Remembered on this device. */
  rail: boolean;
  toggleRail: () => void;
};

const ShellContext = createContext<ShellValue | null>(null);
const RAIL_KEY = "xperts.rail";

export function ShellProvider({ children }: { children: ReactNode }) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [rail, setRail] = useState(false);

  useEffect(() => {
    // Read the saved preference after hydration so server and client markup match.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time sync from localStorage
    if (localStorage.getItem(RAIL_KEY) === "1") setRail(true);
  }, []);
  useEffect(() => {
    document.documentElement.dataset.rail = rail ? "collapsed" : "open";
  }, [rail]);

  const openDrawer = useCallback(() => setDrawerOpen(true), []);
  const closeDrawer = useCallback(() => setDrawerOpen(false), []);
  const toggleRail = useCallback(() => {
    setRail((r) => {
      localStorage.setItem(RAIL_KEY, r ? "0" : "1");
      return !r;
    });
  }, []);

  const value = useMemo(() => ({ drawerOpen, openDrawer, closeDrawer, rail, toggleRail }), [drawerOpen, openDrawer, closeDrawer, rail, toggleRail]);
  return <ShellContext.Provider value={value}>{children}</ShellContext.Provider>;
}

export function useShell() {
  const ctx = useContext(ShellContext);
  if (!ctx) throw new Error("useShell must be used inside ShellProvider");
  return ctx;
}

/** Short tap feedback on phones that allow it (Android). iPhone browsers ignore it. */
export function haptic(ms = 8) {
  if (typeof navigator !== "undefined" && "vibrate" in navigator) {
    try {
      navigator.vibrate(ms);
    } catch {
      /* not allowed here */
    }
  }
}

/** Plays the "fresh wash" sheen over the page once more (used when a sync succeeds). */
export function replayWash() {
  const el = document.querySelector<HTMLElement>("#main .wash");
  if (!el) return;
  el.classList.remove("wash");
  void el.offsetWidth;
  el.classList.add("wash");
}
