import { ENVIRONMENTS, readUser, sessionFile, User, writePrivateFile } from "./environments";
import { expect, test } from "./test";

const MINUTES = 20;

// A person signs in; the session is saved for the tests.
test("sign in by hand", async ({ page, context, env, role }) => {
  test.setTimeout((MINUTES + 1) * 60_000);
  await page.goto("/");
  console.log(`
  In the browser window that just opened:
    1. Click "Sign In" and enter the email of your ${env} ${role === "admin" ? "admin account" : "PLAYER-ONLY test account"}.
    2. Use your passkey, or copy the sign-in link from the email and paste it into THAT window's address bar.
  Waiting up to ${MINUTES} minutes...
`);

  let user: User | undefined;
  await expect
    .poll(
      async () => {
        const { origins } = await context.storageState();
        user = readUser(
          env,
          origins.find(({ origin }) => origin === ENVIRONMENTS[env].url)?.localStorage ?? []
        );
        return !!user;
      },
      { timeout: MINUTES * 60_000, intervals: [2_000], message: "No sign-in was completed" }
    )
    .toBe(true);

  if (role === "admin")
    expect(user!.groups, "This account must be in the admin and player groups").toEqual(
      expect.arrayContaining(["admin", "player"])
    );
  else expect(user!.groups, "This account must be in the player group only").toEqual(["player"]);

  // Dismiss the passkey suggestion so it cannot cover buttons during tests
  await page.goto("/");
  await expect(page.getByText(`Hello, ${user!.name}`)).toBeVisible();
  const suggestion = page.locator(".passwordless-fido-recommendation");
  if (await suggestion.waitFor({ timeout: 6_000 }).then(() => true, () => false))
    await suggestion.getByText("close", { exact: true }).click();

  writePrivateFile(sessionFile(env, role), JSON.stringify(await context.storageState()));
  console.log(`  Signed in as ${user!.name}. Session saved.\n`);
});
