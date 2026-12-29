import { expect, Locator, Page } from "./test";

// The create and edit form is the same in both looks.
export const dialog = (page: Page) => page.getByRole("dialog");
export const field = {
  date: (form: Locator) => form.getByLabel("Select a date and time"),
  game: (form: Locator) => form.getByLabel("Game", { exact: true }),
  bggId: (form: Locator) => form.getByLabel("BGG ID"),
  host: (form: Locator) => form.getByLabel("Choose Host"),
  status: (form: Locator) => form.getByLabel("Status"),
  format: (form: Locator) => form.getByLabel("Choose Format"),
  spots: (form: Locator) => form.getByLabel("Total Spots"),
};

/** Clicks a button that writes to the API and fails with the API's own reason if it is rejected. */
export async function clickAndSave(page: Page, button: Locator, path: "/api/event" | "/api/event/rsvp") {
  const saved = page.waitForResponse(
    (r) => new URL(r.url()).pathname === path && r.request().method() !== "OPTIONS",
    { timeout: 45_000 }
  );
  await button.click();
  const response = await saved;
  expect(response.ok(), `${response.request().method()} ${path}: ${response.status()} ${await response.text()}`).toBe(true);
}

export async function submit(page: Page, buttonName: string) {
  await clickAndSave(page, dialog(page).getByRole("button", { name: buttonName, exact: true }), "/api/event");
  await expect(dialog(page)).toBeHidden({ timeout: 30_000 });
}
