import { defineConfig, devices } from "@playwright/test";
import { ENVIRONMENTS, EnvName, sessionFile } from "./e2e/environments";

const sandbox = { env: "sandbox", baseURL: ENVIRONMENTS.sandbox.url } as const;
const dev = { env: "dev", baseURL: ENVIRONMENTS.dev.url } as const;

export default defineConfig<{}, { env: EnvName }>({
  testDir: "./e2e",
  workers: 2, // the read-only page tests run beside the event tests, which stay in order in one file
  retries: 0, // a retry could hide a real failure and leave extra events behind
  timeout: 90_000,
  expect: { timeout: 20_000 },
  reporter: [["list"]],
  use: {
    ...devices["Desktop Chrome"],
    viewport: { width: 1400, height: 1000 },
    timezoneId: "America/Denver",
    actionTimeout: 20_000,
  },
  projects: [
    // Sandbox: sign in once with `npm run e2e:login`, then reuse the saved session
    { name: "sandbox-login", testMatch: "login.setup.ts", use: { ...sandbox, headless: false } },
    {
      name: "sandbox",
      testMatch: "*.spec.ts",
      use: { ...sandbox, storageState: sessionFile("sandbox"), trace: "retain-on-failure", screenshot: "only-on-failure" },
    },

    // Dev: sign in for every run. No traces, because they would contain the login of a real account
    { name: "dev-login", testMatch: "login.setup.ts", use: { ...dev, headless: false }, teardown: "dev-logout" },
    {
      name: "dev",
      testMatch: "*.spec.ts",
      dependencies: ["dev-login"],
      use: { ...dev, storageState: sessionFile("dev"), screenshot: "only-on-failure" },
    },
    { name: "dev-logout", testMatch: "logout.teardown.ts", use: dev },
  ],
});
