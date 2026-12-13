"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

export type AiMessage = { id: number; from: "user" | "assistant"; text: string; source?: "claude" | "rules"; error?: boolean };

type AiContextValue = {
  open: boolean;
  /** Opens the AI panel. Pass a past question and answer to show that conversation again. */
  openPanel: (seed?: AiMessage[]) => void;
  closePanel: () => void;
  seed: AiMessage[] | null;
  /** Bumped every time a seed is loaded, so the panel can tell a new seed from the old one. */
  seedVersion: number;
};

const AiContext = createContext<AiContextValue | null>(null);

export function AiProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [seed, setSeed] = useState<AiMessage[] | null>(null);
  const [seedVersion, setSeedVersion] = useState(0);
  const openPanel = useCallback((next?: AiMessage[]) => {
    if (Array.isArray(next)) {
      setSeed(next);
      setSeedVersion((v) => v + 1);
    }
    setOpen(true);
  }, []);
  const closePanel = useCallback(() => setOpen(false), []);
  const value = useMemo(() => ({ open, openPanel, closePanel, seed, seedVersion }), [open, openPanel, closePanel, seed, seedVersion]);
  return <AiContext.Provider value={value}>{children}</AiContext.Provider>;
}

export function useAi() {
  const ctx = useContext(AiContext);
  if (!ctx) throw new Error("useAi must be used inside AiProvider");
  return ctx;
}
