import { test as base } from "@playwright/test";
import { EnvName, Role } from "./environments";

/** These tests cover the old look, which prod still uses. Sandbox and dev would otherwise open in the new one. */
export const useOldLook = () => localStorage.setItem("look", "classic");

/** Playwright's test, plus the environment and login chosen by the project in playwright.config.ts. */
export const test = base.extend<{}, { env: EnvName; role: Role }>({
  env: ["sandbox", { option: true, scope: "worker" }],
  role: ["admin", { option: true, scope: "worker" }],
  context: async ({ context }, use) => {
    await context.addInitScript(useOldLook);
    await use(context);
  },
});
export { expect } from "@playwright/test";
export type { Locator, Page } from "@playwright/test";
