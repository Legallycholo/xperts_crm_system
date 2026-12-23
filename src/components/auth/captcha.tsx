"use client";

import { useEffect, useRef } from "react";
import Script from "next/script";
import { turnstileSiteKey } from "@/lib/auth/public-options";

type Turnstile = { render: (el: HTMLElement, o: Record<string, unknown>) => string; reset: (id: string) => void; remove: (id: string) => void };
declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

/** Cloudflare's "are you a person" check. Adds a hidden "captcha" field to the form around it. `attempt` changes after each send. */
export function Captcha({ attempt }: { attempt: unknown }) {
  const box = useRef<HTMLDivElement>(null);
  const id = useRef<string | null>(null);

  const mount = () => {
    if (id.current || !box.current || !window.turnstile) return;
    id.current = window.turnstile.render(box.current, { sitekey: turnstileSiteKey, "response-field-name": "captcha", size: "flexible", theme: "light" });
  };
  useEffect(
    () => () => {
      if (id.current) window.turnstile?.remove(id.current);
      id.current = null;
    },
    [],
  );
  // One check is good for one try, so ask for a new one after each answer from the server.
  useEffect(() => {
    if (id.current) window.turnstile?.reset(id.current);
  }, [attempt]);

  if (!turnstileSiteKey) return null;
  return (
    <>
      <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" strategy="afterInteractive" onReady={mount} />
      <div ref={box} className="min-h-[65px]" />
    </>
  );
}
