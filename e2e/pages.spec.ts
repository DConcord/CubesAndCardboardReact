import { openSignedIn } from "./api";
import { ENVIRONMENTS } from "./environments";
import { expect, Page, test } from "./test";

// Read-only: each page loads its real content while signed in.
const pages: { path: string; check: (page: Page, userName: string, suffix: string) => Promise<void> }[] = [
  {
    path: "/",
    check: async (page, _userName, suffix) => {
      await expect(page.getByRole("heading", { name: `Upcoming Events - ${suffix}` })).toBeVisible();
      await page.getByRole("button", { name: "Previous Events" }).click();
      await expect(page.locator(".accordion-button", { hasText: /^\d{4} Events/ }).first()).toBeVisible();
    },
  },
  {
    path: "/players",
    check: async (page, userName, suffix) => {
      await expect(page.getByRole("heading", { name: `Manage Players - ${suffix}` })).toBeVisible();
      await expect(page.getByRole("table").getByText(userName).first()).toBeVisible();
    },
  },
  {
    path: "/logs",
    check: async (page) => {
      await page.getByRole("button", { name: "Run", exact: true }).click();
      await expect(page.getByText("RSVPs", { exact: true })).toBeVisible({ timeout: 60_000 });
    },
  },
  {
    path: "/tutorials",
    check: async (page) => {
      await expect(page.getByRole("heading", { name: "Game Tutorials" })).toBeVisible();
      await expect(page.getByRole("table")).toBeVisible();
    },
  },
  {
    path: "/tbd",
    check: async (page) => {
      await expect(page.getByRole("heading", { name: "TBD Image Gallery" })).toBeVisible();
      await expect(page.getByText("Game_TBD_17.jpeg")).toBeVisible();
    },
  },
];

for (const { path, check } of pages) {
  test(`${path} loads`, async ({ page, env }) => {
    const problems: string[] = [];
    page.on("pageerror", (error) => problems.push(`Page error: ${error.message}`));
    page.on("response", (response) => {
      const { pathname } = new URL(response.url());
      if (response.status() >= 400 && (pathname.startsWith("/api/") || pathname.endsWith(".json")))
        problems.push(`${response.status()} from ${pathname}`);
    });
    const user = await openSignedIn(env, page, path);
    await check(page, user.name, ENVIRONMENTS[env].titleSuffix);
    await page.waitForLoadState("networkidle");
    await expect(page.getByText(/^Error (Loading|Retreiving|Fetching)/)).toHaveCount(0);
    expect(problems).toEqual([]);
  });
}
