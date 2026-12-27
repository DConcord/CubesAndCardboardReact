import { defineConfig, devices } from "@playwright/test";
import { SANDBOX_URL, SESSION_FILE } from "./e2e/sandbox";

export default defineConfig({
  testDir: "./e2e",
  workers: 2, // the read-only page tests run beside the event tests, which stay in order in one file
  retries: 0, // a retry could hide a real failure and leave extra events behind
  timeout: 90_000,
  expect: { timeout: 20_000 },
  reporter: [["list"]],
  use: {
    ...devices["Desktop Chrome"],
    baseURL: SANDBOX_URL,
    viewport: { width: 1400, height: 1000 },
    timezoneId: "America/Denver",
    actionTimeout: 20_000,
  },
  projects: [
    { name: "login", testMatch: "login.setup.ts" },
    {
      name: "sandbox",
      testMatch: "*.spec.ts",
      use: { storageState: SESSION_FILE, trace: "retain-on-failure", screenshot: "only-on-failure" },
    },
  ],
});
