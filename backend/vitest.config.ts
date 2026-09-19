import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    // Base jetable pour toute la session de tests : jamais celle de .env.
    globalSetup: ["./tests/global-setup.ts"],
    globals: false,
    testTimeout: 20000,
    hookTimeout: 20000,
    fileParallelism: false,
  },
});
