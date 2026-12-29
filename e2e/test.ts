import { test as base } from "@playwright/test";
import { EnvName, Role } from "./environments";

type Look = "classic" | "table"; // as in src/utilities/look.ts

/** Runs in the page before the app starts. Sandbox and dev open in the new look unless told otherwise. */
export const saveLook = (look: Look) => localStorage.setItem("look", look);

/** Playwright's test, plus the environment and login chosen by the project in playwright.config.ts. */
export const test = base.extend<{ look: Look }, { env: EnvName; role: Role }>({
  env: ["sandbox", { option: true, scope: "worker" }],
  role: ["admin", { option: true, scope: "worker" }],
  // Most tests cover the old look, which prod still uses. new-look.spec.ts asks for the new one
  look: ["classic", { option: true }],
  context: async ({ context, look }, use) => {
    await context.addInitScript(saveLook, look);
    await use(context);
  },
});
export { expect } from "@playwright/test";
export type { Locator, Page } from "@playwright/test";
