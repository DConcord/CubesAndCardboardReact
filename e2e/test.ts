import { test as base } from "@playwright/test";
import { EnvName } from "./environments";

/** Playwright's test, plus the environment chosen by the project in playwright.config.ts. */
export const test = base.extend<{}, { env: EnvName }>({
  env: ["sandbox", { option: true, scope: "worker" }],
});
export { expect } from "@playwright/test";
export type { Locator, Page } from "@playwright/test";
