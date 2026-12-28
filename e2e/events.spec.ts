import { LABEL, openSignedIn, snapshot, TestApi } from "./api";
import { EnvName } from "./environments";
import { expect, Locator, Page, test } from "./test";
import { formatIsoDate } from "../src/utilities";

// One event is taken through its whole life in a real environment, using the real UI.
// Self-cleaning: only events created here are changed, and afterAll removes them even when a test fails.
test.describe.configure({ mode: "serial" });

const run = `${LABEL}${Date.now().toString(36)}]`;
const BGG_ID = 1406; // its image is already in sandbox and dev, so nothing is fetched from BoardGameGeek

let target: EnvName;
let api: TestApi;
let before: ReturnType<typeof snapshot> | undefined;
let hostId: string;
let dates: string[]; // unused days about two months out, as datetime-local values
let originalId: string;
let cloneId: string;

test.beforeAll(async ({ browser, env }) => {
  target = env;
  api = await TestApi.connect(env, browser);
  hostId = await api.quietHost();

  await api.removeTestEvents(); // left by an interrupted run
  before = snapshot(await api.allEvents());
  dates = await api.unusedDates();
});

test.afterAll(async () => {
  if (!api) return;
  try {
    if (!before) return; // stopped before anything was written
    await api.removeTestEvents();
    expect(snapshot(await api.allEvents()), "Existing events changed during the run").toEqual(before);
  } finally {
    await api.close();
  }
});

const card = (page: Page, text: string) => page.locator(".card").filter({ hasText: text });
const dialog = (page: Page) => page.getByRole("dialog");
const field = {
  date: (form: Locator) => form.getByLabel("Select a date and time"),
  game: (form: Locator) => form.getByLabel("Game", { exact: true }),
  bggId: (form: Locator) => form.getByLabel("BGG ID"),
  host: (form: Locator) => form.getByLabel("Choose Host"),
  status: (form: Locator) => form.getByLabel("Status"),
  format: (form: Locator) => form.getByLabel("Choose Format"),
  spots: (form: Locator) => form.getByLabel("Total Spots"),
};

/** Clicks a button that writes to the API and fails with the API's own reason if it is rejected. */
async function clickAndSave(page: Page, button: Locator, path: "/api/event" | "/api/event/rsvp") {
  const saved = page.waitForResponse(
    (r) => new URL(r.url()).pathname === path && r.request().method() !== "OPTIONS",
    { timeout: 45_000 }
  );
  await button.click();
  const response = await saved;
  expect(response.ok(), `${response.request().method()} ${path}: ${response.status()} ${await response.text()}`).toBe(true);
}

async function submit(page: Page, buttonName: string) {
  await clickAndSave(page, dialog(page).getByRole("button", { name: buttonName, exact: true }), "/api/event");
  await expect(dialog(page)).toBeHidden({ timeout: 30_000 });
}

/** Opens the event whose card shows `cardText`, edits the form, and saves. */
async function modify(page: Page, cardText: string, edit: (form: Locator) => Promise<void>) {
  await openSignedIn(target, page);
  await card(page, cardText).getByRole("button", { name: "Modify" }).click();
  await edit(dialog(page));
  await submit(page, "Update Event");
  await page.reload();
}

async function idOf(game: string) {
  let id: string | undefined;
  await expect
    .poll(async () => (id = (await api.allEvents()).find((e) => e.game === game)?.event_id), {
      message: `"${game}" was not saved`,
    })
    .toBeTruthy();
  api.journal.add(id!);
  return id!;
}

test("create", async ({ page }) => {
  const game = `${run} Original`;
  await openSignedIn(target, page);
  await page.getByRole("button", { name: "Create Event" }).click();
  const form = dialog(page);
  await field.host(form).selectOption(hostId);
  await field.date(form).fill(dates[0]);
  await field.game(form).fill(game);
  await field.bggId(form).fill(String(BGG_ID));
  await submit(page, "Create Event");
  originalId = await idOf(game);
  await page.reload();
  await expect(card(page, game)).toContainText(formatIsoDate(`${dates[0]}:00-07:00`));
  expect(await api.event(originalId)).toMatchObject({ host: hostId, format: "Open", bgg_id: BGG_ID });
});

test("a lost reply does not create a second event", async ({ page }) => {
  const game = `${run} Lost reply`;
  await openSignedIn(target, page);
  await page.getByRole("button", { name: "Create Event" }).click();
  const form = dialog(page);
  await field.host(form).selectOption(hostId);
  await field.date(form).fill(dates[2]);
  await field.game(form).fill(game);
  await field.bggId(form).fill(String(BGG_ID));

  // The API saves the event, but the browser never hears back
  const statuses: number[] = [];
  await page.route("**/api/event", async (route) => {
    statuses.push((await route.fetch()).status());
    await route.abort();
  });
  const save = form.getByRole("button", { name: "Create Event", exact: true });
  for (const attempt of [1, 2]) {
    await save.click();
    await expect.poll(() => statuses.length, { timeout: 45_000 }).toBe(attempt);
    await expect(save).toBeEnabled();
    await expect(form.getByText(/This event was already saved/)).toBeVisible();
  }
  expect(statuses[0]).toBe(201);
  expect(statuses[1], "The API should refuse an ID that exists").toBeGreaterThanOrEqual(400);

  const saved = (await api.allEvents()).filter((e) => e.game === game);
  expect(saved).toHaveLength(1);
  await api.http.delete("/api/event", { params: { event_id: saved[0].event_id } });
});

test("modify name and date", async ({ page }) => {
  await modify(page, `${run} Original`, async (form) => {
    await field.game(form).fill(`${run} Renamed`);
    await field.date(form).fill(dates[1]);
  });
  await expect(card(page, `${run} Renamed`)).toContainText(formatIsoDate(`${dates[1]}:00-07:00`));
  await expect(card(page, `${run} Original`)).toHaveCount(0);
});

test("cancel and restore", async ({ page }) => {
  const game = `${run} Renamed`;
  await modify(page, game, async (form) => void (await field.status(form).selectOption("Cancelled")));
  await expect(card(page, game)).toContainText("[Cancelled]");
  await modify(page, game, async (form) => void (await field.status(form).selectOption("Normal")));
  await expect(card(page, game)).not.toContainText("[Cancelled]");
});

test("change format: Reserved, Private, then Open", async ({ page }) => {
  test.setTimeout(180_000);
  const game = `${run} Renamed`;
  await modify(page, game, async (form) => {
    await field.format(form).selectOption("Reserved");
    await field.spots(form).fill("4");
  });
  await expect(card(page, game)).toContainText("Spots: 3"); // the host takes one

  let toggled = "";
  let invited = false;
  await modify(page, game, async (form) => {
    await field.format(form).selectOption("Private");
    const pool = form.getByText("Choose Private Player Pool").locator("xpath=..");
    const player = pool.locator("input[type=checkbox]:enabled").first();
    toggled = await player.inputValue();
    await player.click();
    invited = await player.isChecked();
  });
  await expect(card(page, game)).toContainText("Private");
  const saved = await api.event(originalId);
  expect(saved.format).toBe("Private");
  expect(saved.player_pool.includes(toggled)).toBe(invited);

  await modify(page, game, async (form) => void (await field.format(form).selectOption("Open")));
  await expect(card(page, game)).toContainText("Open Event");
});

test("change game to TBD and back", async ({ page }) => {
  const day = formatIsoDate(`${dates[1]}:00-07:00`); // the TBD card has no test label, so find it by its unused date
  await modify(page, `${run} Renamed`, async (form) => field.game(form).fill("TBD"));
  await expect(card(page, day)).toContainText("TBD");
  const tbd = await api.event(originalId);
  expect(tbd.bgg_id).toBeUndefined();
  expect(tbd.tbd_pic).toMatch(/^Game_TBD_/);

  await modify(page, day, async (form) => {
    await field.game(form).fill(`${run} Renamed`);
    await field.bggId(form).fill(String(BGG_ID));
  });
  await expect(card(page, `${run} Renamed`)).toBeVisible();
});

test("clone", async ({ page }) => {
  await openSignedIn(target, page);
  await card(page, `${run} Renamed`).getByRole("button", { name: "Clone" }).click();
  const form = dialog(page);
  await field.game(form).fill(`${run} Clone`);
  await field.date(form).fill(dates[2]);
  await submit(page, "Create Event");
  cloneId = await idOf(`${run} Clone`);
  expect(cloneId).not.toBe(originalId);
  await page.reload();
  await expect(card(page, `${run} Clone`)).toBeVisible();
  await expect(card(page, `${run} Renamed`)).toBeVisible();
});

test("RSVP yes, no, then clear", async ({ page }) => {
  await openSignedIn(target, page);
  const event = card(page, `${run} Clone`);
  const yes = event.getByRole("button", { name: "Yes", exact: true });
  const no = event.getByRole("button", { name: "No", exact: true });
  const rsvp = async () => {
    const { attending, not_attending } = await api.event(cloneId);
    return { yes: attending.includes(api.user.id), no: not_attending.includes(api.user.id) };
  };

  await clickAndSave(page, yes, "/api/event/rsvp");
  await page.reload();
  await expect(yes).toHaveClass(/btn-success/);
  expect(await rsvp()).toEqual({ yes: true, no: false });

  await clickAndSave(page, no, "/api/event/rsvp");
  await page.reload();
  await expect(no).toHaveClass(/btn-secondary/);
  await expect(yes).not.toHaveClass(/btn-success/);
  expect(await rsvp()).toEqual({ yes: false, no: true });

  await clickAndSave(page, no, "/api/event/rsvp");
  await page.reload();
  await expect(no).toHaveClass(/btn-outline-secondary/);
  expect(await rsvp()).toEqual({ yes: false, no: false });
});

test("final scores", async ({ page }) => {
  const game = `${run} Clone`;
  const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  await modify(page, game, async (form) => field.date(form).fill(`${yesterday}T12:00`));
  await expect(card(page, game)).toContainText("[Complete]");
  await modify(page, game, async (form) => {
    await form.getByPlaceholder("Score").fill("42");
    await form.getByRole("button", { name: "Save Scores" }).click();
  });
  await card(page, game).getByRole("button", { name: "Final Scores" }).click();
  await expect(card(page, game).getByRole("cell", { name: "42", exact: true })).toBeVisible();
  expect((await api.event(cloneId)).finalScore).toEqual([{ place: 1, player: hostId, score: "42" }]);
});

test("delete", async ({ page }) => {
  await openSignedIn(target, page);
  for (const game of [`${run} Clone`, `${run} Renamed`]) {
    await card(page, game).getByRole("button", { name: "Delete" }).click();
    const confirm = dialog(page).getByRole("button", { name: "Delete" });
    await expect(confirm).toBeDisabled();
    await dialog(page).locator("#delete_event").fill("DELETE");
    await submit(page, "Delete");
    await page.reload();
    await expect(page.getByRole("heading", { name: /Upcoming Events/ })).toBeVisible();
    await expect(card(page, game)).toHaveCount(0);
  }
  const remaining = (await api.allEvents()).map(({ event_id }) => event_id);
  expect(remaining).not.toContain(originalId);
  expect(remaining).not.toContain(cloneId);
});
