import { createHash, randomBytes } from "node:crypto";

/** The secret part of a confirmation link. Only its hash is stored, so a copy of the database cannot confirm anyone. */
export const newConfirmToken = () => randomBytes(32).toString("base64url");
export const hashConfirmToken = (token: string) => createHash("sha256").update(token).digest("hex");
export const looksLikeConfirmToken = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9_-]{43}$/.test(v);
