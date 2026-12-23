/** Anthropic list prices in dollars per million tokens (checked 2026-12-23): input, output. */
const PRICES: Record<string, [number, number]> = {
  "claude-haiku-5-5": [0.1, 0.5],
  "claude-sonnet-5-5": [2, 10],
  "claude-sonnet-5-6": [2, 10],
  "claude-opus-5-5": [4, 20],
  "claude-opus-5-6": [4, 20],
};
/** A model we do not know is counted at a high price, so the monthly limit errs on the safe side. */
const UNKNOWN: [number, number] = [10, 50];

export type Usage = { input_tokens?: number; output_tokens?: number; cache_creation_input_tokens?: number; cache_read_input_tokens?: number };

/** Estimated cost. Cached reading costs a tenth of normal input, saving to the cache a quarter more. */
export function costUsd(model: string, u: Usage): number {
  const [input, output] = PRICES[model] ?? UNKNOWN;
  const units = (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) * 1.25 + (u.cache_read_input_tokens ?? 0) * 0.1;
  return Math.round((units * input + (u.output_tokens ?? 0) * output)) / 1_000_000;
}
