import { expect, test } from "@playwright/test";
import { readUser, SANDBOX_URL, SESSION_FILE, User, writePrivateFile } from "./sandbox";

const MINUTES = 20;

// Run with `npm run e2e:login`. A person signs in; the session is saved for the sandbox tests.
test("sign in to sandbox by hand", async ({ page, context }) => {
  test.setTimeout((MINUTES + 1) * 60_000);
  await page.goto("/");
  console.log(`
  In the browser window that just opened:
    1. Click "Sign In" and enter the email of your sandbox admin account.
    2. Copy the sign-in link from the email and paste it into THAT window's address bar.
  Waiting up to ${MINUTES} minutes...
`);

  let user: User | undefined;
  await expect
    .poll(
      async () => {
        const { origins } = await context.storageState();
        user = readUser(origins.find(({ origin }) => origin === SANDBOX_URL)?.localStorage ?? []);
        return !!user;
      },
      { timeout: MINUTES * 60_000, intervals: [2_000], message: "No sign-in was completed" }
    )
    .toBe(true);

  expect(user!.groups, "This account must be in the admin and player groups").toEqual(
    expect.arrayContaining(["admin", "player"])
  );

  // Dismiss the passkey suggestion so it cannot cover buttons during tests
  await page.goto("/");
  await expect(page.getByText(`Hello, ${user!.name}`)).toBeVisible();
  const suggestion = page.locator(".passwordless-fido-recommendation");
  if (await suggestion.waitFor({ timeout: 6_000 }).then(() => true, () => false))
    await suggestion.getByText("close", { exact: true }).click();

  writePrivateFile(SESSION_FILE, JSON.stringify(await context.storageState()));
  console.log(`  Signed in as ${user!.name}. Session saved; you can now run: npm run e2e\n`);
});
