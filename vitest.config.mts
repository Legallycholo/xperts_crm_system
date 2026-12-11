import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

const src = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  // "server-only" throws outside a server bundle, so tests swap in an empty module.
  resolve: { alias: { "@": src("./src"), "server-only": src("./src/test/server-only-stub.ts") } },
  test: { environment: "node", include: ["src/**/*.test.ts"] },
});
