import { defineConfig, devices } from "@playwright/test";
import { ENVIRONMENTS, EnvName, Role, sessionFile } from "./e2e/environments";

const sandbox = { env: "sandbox", baseURL: ENVIRONMENTS.sandbox.url } as const;
const dev = { env: "dev", baseURL: ENVIRONMENTS.dev.url } as const;
// Installed Chrome, because macOS does not share its saved passkeys with Playwright's own browser
const signInWindow = { channel: "chrome", headless: false } as const;

export default defineConfig<{}, { env: EnvName; role: Role }>({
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
    { name: "sandbox-login", testMatch: "login.setup.ts", use: { ...sandbox, ...signInWindow } },
    {
      name: "sandbox",
      testMatch: "*.spec.ts",
      testIgnore: ["permissions.spec.ts", "new-look.spec.ts"],
      use: { ...sandbox, storageState: sessionFile("sandbox"), trace: "retain-on-failure", screenshot: "only-on-failure" },
    },

    // The new look. Runs after the sandbox tests, because both compare and clean up the same events
    {
      name: "sandbox-new-look",
      testMatch: "new-look.spec.ts",
      dependencies: ["sandbox"],
      use: { ...sandbox, storageState: sessionFile("sandbox"), trace: "retain-on-failure", screenshot: "only-on-failure" },
    },

    // Sandbox permissions: needs a second, player-only login (`npm run e2e:login:player`).
    // Runs after the sandbox tests, because both compare and clean up the same events
    {
      name: "sandbox-player-login",
      testMatch: "login.setup.ts",
      use: { ...sandbox, ...signInWindow, role: "player" },
    },
    {
      name: "sandbox-permissions",
      testMatch: "permissions.spec.ts",
      dependencies: ["sandbox"],
      use: { ...sandbox, storageState: sessionFile("sandbox", "player") },
    },

    // Dev: sign in for every run. No traces, because they would contain the login of a real account
    { name: "dev-login", testMatch: "login.setup.ts", use: { ...dev, ...signInWindow }, teardown: "dev-logout" },
    {
      name: "dev",
      testMatch: "*.spec.ts",
      testIgnore: [
        "permissions.spec.ts", // dev accounts belong to real players
        "profile.spec.ts",
        "new-look.spec.ts", // sandbox only for now
      ],
      dependencies: ["dev-login"],
      use: { ...dev, storageState: sessionFile("dev"), screenshot: "only-on-failure" },
    },
    { name: "dev-logout", testMatch: "logout.teardown.ts", use: dev },

    // Prod: signed out and view-only. The other tests write data and must never run there
    { name: "prod-smoke", testMatch: "prod.smoke.ts", use: { baseURL: "https://events.cubesandcardboard.net" } },
  ],
});
