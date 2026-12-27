import { test as base } from "@playwright/test";
import { EnvName, Role } from "./environments";

/** Playwright's test, plus the environment and login chosen by the project in playwright.config.ts. */
export const test = base.extend<{}, { env: EnvName; role: Role }>({
  env: ["sandbox", { option: true, scope: "worker" }],
  role: ["admin", { option: true, scope: "worker" }],
});
export { expect } from "@playwright/test";
export type { Locator, Page } from "@playwright/test";
