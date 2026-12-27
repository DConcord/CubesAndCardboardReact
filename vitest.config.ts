import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// Date formatting in the event form uses the local timezone
process.env.TZ = "America/Denver";

export default defineConfig({
  envDir: "./src/env",
  plugins: [react()],
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.{ts,tsx}"],
    globalSetup: "./scripts/contract.mjs",
    setupFiles: "./src/test/setup.ts",
    restoreMocks: true,
    env: {
      // Vitest runs in "test" mode, so .env.test would otherwise point at the real dev API.
      // ".invalid" never resolves, so a request that escapes MSW cannot reach a live environment.
      VITE_API_URL: "api.test.invalid",
      VITE_PROD_API_URL: "api.test.invalid",
    },
  },
});
