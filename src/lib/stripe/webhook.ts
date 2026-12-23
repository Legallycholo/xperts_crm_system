import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

const TOLERANCE_SECONDS = 300;

/** Stripe's documented manual check: HMAC-SHA256 over "timestamp.rawBody", v1 only, constant-time, recent timestamps only. */
export function verifyStripeSignature(rawBody: string, header: string | null, secret: string, nowSeconds = Math.floor(Date.now() / 1000)): boolean {
  if (!header || !secret || header.length > 4000) return false;
  const parts = header.split(",").map((p) => p.trim().split("=", 2) as [string, string | undefined]);
  const timestamp = parts.find(([k]) => k === "t")?.[1];
  if (!timestamp || !/^\d{1,12}$/.test(timestamp)) return false;
  if (Math.abs(nowSeconds - Number(timestamp)) > TOLERANCE_SECONDS) return false;
  const expected = createHmac("sha256", secret).update(`${timestamp}.${rawBody}`, "utf8").digest();
  // Several v1 values are sent while a signing secret is being rolled; any match is enough.
  return parts.some(([k, v]) => {
    if (k !== "v1" || !v || !/^[0-9a-f]{64}$/i.test(v)) return false;
    return timingSafeEqual(Buffer.from(v, "hex"), expected);
  });
}

/** Events that can change the money we show. Each one only triggers a fresh read from Stripe. */
export const isMoneyEvent = (type: unknown): boolean => typeof type === "string" && /^(charge\.|refund\.|payment_intent\.succeeded$)/.test(type);
