import { LABEL, openSignedIn, snapshot, TestApi } from "./api";
import { clickAndSave, dialog, field, submit } from "./eventForm";
import { expect, Locator, Page, test } from "./test";
import { isHolidaySeason, shortDate, yearOf } from "../src/table/dates";

// The new look (src/table), using the real UI and API.
test.use({ look: "table" });

const HOLIDAY = "The table is resting for the holidays";
const EVERYDAY = "The next game is still in the box";

test.describe("one event, from creation to final scores", () => {
  // Self-cleaning: only the event created here is changed, and afterAll removes it even when a test fails.
  test.describe.configure({ mode: "serial" });

  const run = `${LABEL}${Date.now().toString(36)}]`;
  const BGG_ID = 1406; // its image is already in sandbox, so nothing is fetched from BoardGameGeek
  const created = `${run} New look`;
  const renamed = `${run} Renamed`;

  let api: TestApi;
  let before: ReturnType<typeof snapshot> | undefined;
  let hostId: string;
  let hostName: string;
  let dates: string[];
  let eventId: string;

  test.beforeAll(async ({ browser, env }) => {
    api = await TestApi.connect(env, browser);
    hostId = await api.quietHost();
    hostName = (await api.players()).Users[hostId].attrib.given_name;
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

  const card = (page: Page, game: string) => page.getByRole("article").filter({ hasText: game });
  const badge = (day: string) => `${Number(day.slice(8, 10))}`;

  async function modify(page: Page, game: string, edit: (form: Locator) => Promise<void>) {
    await card(page, game).getByRole("button", { name: `Manage ${game}` }).click();
    await page.getByRole("button", { name: "Modify", exact: true }).click();
    await edit(dialog(page));
    await submit(page, "Update Event");
    await page.reload();
  }

  test("create", async ({ page, env }) => {
    await openSignedIn(env, page);
    await page.getByRole("button", { name: "Create event" }).click();
    const form = dialog(page);
    await field.host(form).selectOption(hostId);
    await field.date(form).fill(dates[0]);
    await field.game(form).fill(created);
    await field.bggId(form).fill(String(BGG_ID));
    await submit(page, "Create Event");
    const saved = (await api.allEvents()).find(({ game }) => game === created);
    expect(saved, "The event was not saved").toMatchObject({ host: hostId, format: "Open", bgg_id: BGG_ID });
    eventId = saved!.event_id;
    api.journal.add(eventId);

    await page.reload();
    const event = card(page, created);
    await expect(event).toContainText(`Hosted by ${hostName}`);
    await expect(event).toContainText("Open table.");
    await expect(event.getByText(badge(dates[0]), { exact: true })).toBeVisible();
    // The bars that the API adds to game art are trimmed, so the picture is no longer square
    const art = event.getByRole("img", { name: `${created} art` });
    await expect.poll(() => art.evaluate((img: HTMLImageElement) => img.naturalWidth / img.naturalHeight)).toBeGreaterThan(1.1);
  });

  test("edit name, date and seats", async ({ page, env }) => {
    await openSignedIn(env, page);
    await modify(page, created, async (form) => {
      await field.game(form).fill(renamed);
      await field.date(form).fill(dates[1]);
      await field.format(form).selectOption("Reserved");
      await field.spots(form).fill("4");
    });
    const event = card(page, renamed);
    await expect(event).toContainText("3 seats left."); // the host takes one
    await expect(event.getByText(badge(dates[1]), { exact: true })).toBeVisible();
    await expect(card(page, created)).toHaveCount(0);
    expect(await api.event(eventId)).toMatchObject({ game: renamed, format: "Reserved", total_spots: 4 });
  });

  test("RSVP yes, no, then clear", async ({ page, env }) => {
    await openSignedIn(env, page);
    const event = card(page, renamed);
    const button = (name: string) => event.getByRole("button", { name, exact: true });
    const rsvp = async () => {
      const { attending, not_attending } = await api.event(eventId);
      return { yes: attending.includes(api.user.id), no: not_attending.includes(api.user.id) };
    };

    await clickAndSave(page, button("I'm in"), "/api/event/rsvp");
    await expect(event).toContainText("You're in");
    await page.reload();
    await expect(event).toContainText("You're in");
    await expect(event).toContainText("2 seats left.");
    expect(await rsvp()).toEqual({ yes: true, no: false });

    await button("Change").click();
    await clickAndSave(page, button("Can't make it"), "/api/event/rsvp");
    await page.reload();
    await expect(event).toContainText("You can't make it");
    await expect(event).toContainText("3 seats left.");
    expect(await rsvp()).toEqual({ yes: false, no: true });

    await button("Change").click();
    await clickAndSave(page, button("Clear my answer"), "/api/event/rsvp");
    await page.reload();
    await expect(button("I'm in")).toBeVisible();
    expect(await rsvp()).toEqual({ yes: false, no: false });
  });

  test("Past games shows the event, its year and its final scores", async ({ page, env }) => {
    const played = `${new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10)}T12:00`;
    const date = `${played}:00-07:00`;
    await openSignedIn(env, page);
    await modify(page, renamed, async (form) => field.date(form).fill(played));
    await expect(page.getByRole("link", { name: "Past games" })).toBeVisible();
    await expect(card(page, renamed)).toHaveCount(0); // no longer upcoming

    await page.getByRole("link", { name: "Past games" }).click();
    await page.getByRole("group", { name: "Year" }).getByRole("button", { name: yearOf(date) }).click();
    await expect(page.getByRole("heading", { name: `${yearOf(date)} in review` })).toBeVisible();
    const tile = card(page, renamed);
    await expect(tile).toContainText(shortDate(date));
    await expect(tile).toContainText("Who played");

    await modify(page, renamed, async (form) => {
      await form.getByPlaceholder("Score").fill("42");
      await form.getByRole("button", { name: "Save Scores" }).click();
    });
    await tile.getByText(`${hostName} won`).click();
    await expect(tile.getByRole("listitem")).toHaveText(`1. ${hostName}42`);
    expect((await api.event(eventId)).finalScore).toEqual([{ place: 1, player: hostId, score: "42" }]);
  });
});

// Read-only from here: these pretend that there are no upcoming events, and write nothing
async function hideUpcomingEvents(page: Page) {
  await page.route(
    ({ pathname, searchParams }) =>
      pathname === "/events.json" || (pathname === "/api/events" && !searchParams.get("dateGte")),
    (route) => (route.request().method() === "GET" ? route.fulfill({ json: [] }) : route.continue())
  );
}

test("the no-events page, signed in", async ({ page, env }) => {
  await hideUpcomingEvents(page);
  await openSignedIn(env, page);
  await expect(page.getByRole("heading", { name: isHolidaySeason() ? HOLIDAY : EVERYDAY })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Last on the table" })).toBeVisible();
  await expect(page.getByRole("main")).not.toContainText(/private/i);
});

test("the Events button previews both no-events pages", async ({ page, env }) => {
  await openSignedIn(env, page);
  const button = page.getByRole("button", { name: /^Events:/ });
  await expect(button).toHaveText("Events: real");
  await button.click();
  await expect(page.getByRole("heading", { name: HOLIDAY })).toBeVisible();
  await button.click();
  await expect(page.getByRole("heading", { name: EVERYDAY })).toBeVisible();
  await button.click();
  await expect(page.getByRole("heading", { name: EVERYDAY })).toHaveCount(0);
});

test.describe("signed out", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("the no-events page offers sign-in and shows no past games", async ({ page }) => {
    await hideUpcomingEvents(page);
    await page.goto("/");
    await expect(page.getByRole("heading", { name: isHolidaySeason() ? HOLIDAY : EVERYDAY })).toBeVisible();
    await expect(page.getByRole("main").getByRole("button", { name: "Sign in" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Last on the table" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Past games" })).toHaveCount(0);
    await expect(page.getByRole("main")).not.toContainText(/private/i);
  });
});
