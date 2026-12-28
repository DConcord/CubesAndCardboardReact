import { devices, expect, test } from "@playwright/test";

// A signed-out, view-only check to run after a prod deploy. It never signs in,
// and anything other than a read is blocked in the browser before it is sent.
const pages = [
  { path: "/", heading: "Upcoming Events" },
  { path: "/tbd", heading: "TBD Image Gallery" },
];
const { viewport, userAgent, isMobile, hasTouch, deviceScaleFactor } = devices["iPhone 13"];
const screens = {
  desktop: {},
  phone: { viewport, userAgent, isMobile, hasTouch, deviceScaleFactor },
};

test.beforeEach(async ({ page }) => {
  await page.route("**/*", (route) =>
    ["GET", "HEAD"].includes(route.request().method()) ? route.continue() : route.abort()
  );
});

for (const [screen, options] of Object.entries(screens))
  test.describe(screen, () => {
    test.use(options);
    for (const { path, heading } of pages)
      test(`${path} loads`, async ({ page }) => {
        const problems: string[] = [];
        page.on("pageerror", (error) => problems.push(`Page error: ${error.message}`));
        page.on("request", (request) => {
          if (!["GET", "HEAD"].includes(request.method())) problems.push(`Blocked ${request.method()} ${request.url()}`);
        });
        page.on("response", (response) => {
          // Direct links return 403 with the right page, so only other files are checked
          if (response.status() >= 400 && !response.request().isNavigationRequest())
            problems.push(`${response.status()} from ${response.url()}`);
        });
        await page.goto(path);
        await expect(page.getByRole("heading", { name: heading, exact: true })).toBeVisible();
        await page.waitForLoadState("networkidle");
        await expect(page.getByText(/^Error (Loading|Retreiving|Fetching)/)).toHaveCount(0);
        expect(problems).toEqual([]);
      });
  });

for (const file of ["events.json", "players_groups.json", "game_tutorials.json"])
  test(`${file} is available`, async ({ request }) => {
    const response = await request.get(`/${file}`);
    expect(response.status()).toBe(200);
    expect(typeof (await response.json())).toBe("object");
  });

test("protected pages send signed-out visitors home", async ({ page, baseURL }) => {
  for (const path of ["/players", "/logs", "/tutorials"]) {
    await page.goto(path);
    await expect(page).toHaveURL(`${baseURL}/`);
  }
});
