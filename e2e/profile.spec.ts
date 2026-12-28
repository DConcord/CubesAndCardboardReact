import { openSignedIn, TestApi } from "./api";
import { expect, Page, test } from "./test";
import type { PlayerEmailAlertPreferences, PlayerGet } from "../src/types/Players";

// The signed-in sandbox account edits its own profile through the real form, then gets it back.
// The email address is never changed: that would send a verification code.
test.describe.configure({ mode: "serial" });

let api: TestApi;
let profile: PlayerGet["attrib"] | undefined;
let alerts: PlayerEmailAlertPreferences | undefined;

async function readProfile() {
  const response = await api.http.get("/api/players", { params: { refresh: "no" } });
  expect(response.status()).toBe(200);
  return (await response.json()).Users[api.user.id].attrib as PlayerGet["attrib"];
}

async function readAlerts() {
  const response = await api.http.get("/api/alerts/player", { params: { user_id: api.user.id } });
  expect(response.status()).toBe(200);
  return (await response.json()) as PlayerEmailAlertPreferences;
}

test.beforeAll(async ({ browser, env }) => {
  expect(env, "Profile tests change a real account, so they run only in sandbox").toBe("sandbox");
  api = await TestApi.connect(env, browser);
  const current = await readProfile();
  expect(current.family_name ?? "", "An interrupted run left a test last name: correct it in your profile").not.toMatch(
    /^E2E /
  );
  alerts = await readAlerts();
  profile = current;
});

test.afterAll(async () => {
  if (!api) return;
  try {
    if (!profile || !alerts) return; // stopped before anything was changed
    const { given_name, family_name, email, phone_number, "custom:prev_sub": prev_sub } = profile;
    const restored = await Promise.all([
      api.http.put("/api/player/self", {
        data: {
          user_id: api.user.id,
          accessToken: api.user.accessToken,
          given_name,
          email,
          ...(family_name && { family_name }),
          ...(phone_number && { phone_number }),
          ...(prev_sub && { "custom:prev_sub": prev_sub }),
        },
      }),
      api.http.put("/api/alerts/player", { data: { user_id: api.user.id, alert_subscriptions: alerts } }),
    ]);
    for (const response of restored) expect(response.status(), await response.text()).toBe(201);
    expect(await readAlerts(), "Email alerts were not restored").toEqual(alerts);
    const now = await readProfile();
    expect({ ...now, family_name: now.family_name || "" }, "The profile was not restored").toEqual({
      ...profile,
      family_name: family_name || "",
    });
  } finally {
    await api.close();
  }
});

async function openProfile(page: Page) {
  await openSignedIn("sandbox", page);
  await page.getByText(/^Hello, /).click();
  const form = page.getByRole("dialog");
  await expect(form.getByLabel("Email Alert Subscriptions")).toBeVisible();
  return form;
}

async function save(page: Page, path: string) {
  const saved = page.waitForResponse((r) => new URL(r.url()).pathname === path && r.request().method() === "PUT");
  await page.getByRole("dialog").getByRole("button", { name: "Update", exact: true }).click();
  const response = await saved;
  expect(response.status(), `PUT ${path}: ${await response.text()}`).toBe(201);
}

test("change last name", async ({ page }) => {
  const name = `E2E ${Date.now().toString(36)}`;
  const form = await openProfile(page);
  await form.getByLabel("Last Name").fill(name);
  await save(page, "/api/player/self");
  await expect.poll(readProfile).toEqual({ ...profile, family_name: name });
});

test("change an email alert", async ({ page }) => {
  const form = await openProfile(page);
  const hosted = form.locator("#rsvp_hosted");
  const wanted = !alerts!.rsvp_hosted;
  await expect(hosted).toBeChecked({ checked: !wanted });
  await hosted.setChecked(wanted);
  await save(page, "/api/alerts/player");
  // Admins can have only one kind of alert, so choosing this one clears the others
  await expect
    .poll(readAlerts)
    .toMatchObject({ rsvp_hosted: wanted, rsvp_all: false, rsvp_all_debug: false });
});
