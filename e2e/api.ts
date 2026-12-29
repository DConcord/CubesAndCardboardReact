import fs from "node:fs";
import { APIRequestContext, Browser, expect, Page, request } from "@playwright/test";
import { ENVIRONMENTS, EnvName, journalFile, readUser, Role, sessionFile, User, writePrivateFile } from "./environments";
import type { ExistingGameKnightEvent } from "../src/types/Events";
import type { AllEmailAlertPreferences, PlayersGroups } from "../src/types/Players";
import { saveLook } from "./test";

export const LABEL = "[E2E ";

/** Opens a page and waits until the app has restored (and if needed renewed) the saved login. */
export async function openSignedIn(env: EnvName, page: Page, path = "/"): Promise<User> {
  // Start at the home page: while the app renews an expired token, protected pages redirect there
  await page.goto("/");
  const userName = page.getByText(/^Hello, /).or(page.locator(".table-header .user-name")); // old look, new look
  await expect(
    userName,
    "Not signed in. The saved session may have expired: run `npm run e2e:login`"
  ).toBeVisible();
  if (path !== "/") {
    await page.goto(path);
    await expect(userName).toBeVisible();
  }
  const items = await page.evaluate(() => Object.entries(localStorage).map(([name, value]) => ({ name, value })));
  return readUser(env, items)!;
}

/** Direct access to the API, used for safety checks, verification and cleanup. */
export class TestApi {
  private constructor(readonly http: APIRequestContext, readonly user: User, readonly journal: Journal) {}

  static async connect(env: EnvName, browser: Browser, role: Role = "admin") {
    const { url } = ENVIRONMENTS[env];
    const session = sessionFile(env, role);
    if (!fs.existsSync(session))
      throw new Error(`No saved session: run \`npm run e2e:login${role === "admin" ? "" : `:${role}`}\``);
    const page = await browser.newPage({ storageState: session, baseURL: url });
    await page.addInitScript(saveLook, "classic" as const);
    try {
      const user = await openSignedIn(env, page);
      const http = await request.newContext({
        baseURL: url,
        // The API rejects requests that do not name the site they came from, as a browser would
        extraHTTPHeaders: {
          Authorization: `Bearer ${user.idToken}`,
          Origin: url,
          Referer: `${url}/`,
        },
      });
      return new TestApi(http, user, journalFor(env));
    } finally {
      await page.context().close();
    }
  }

  private async get<T>(path: string, params?: Record<string, string>): Promise<T> {
    const response = await this.http.get(path, { params });
    expect(response.ok(), `GET ${path}: ${response.status()} ${await response.text()}`).toBe(true);
    return response.json();
  }

  allEvents = () => this.get<ExistingGameKnightEvent[]>("/api/events", { dateGte: "all" });
  alerts = () => this.get<AllEmailAlertPreferences>("/api/alerts");
  players = () => this.get<PlayersGroups>("/players_groups.json");

  async event(id: string) {
    const event = (await this.allEvents()).find(({ event_id }) => event_id === id);
    if (!event) throw new Error(`Event ${id} not found`);
    return event;
  }

  /** Creates an event directly, for tests that are not about the event form. */
  async createEvent(event: Partial<ExistingGameKnightEvent> & Pick<ExistingGameKnightEvent, "game" | "date" | "host">) {
    const response = await this.http.post("/api/event", {
      data: {
        event_type: "GameKnight",
        format: "Open",
        organizer: "",
        attending: [],
        not_attending: [],
        player_pool: [], // the API recalculates this for open events
        ...event,
      },
    });
    expect(response.ok(), `Create: ${response.status()} ${await response.text()}`).toBe(true);
    const id = (await this.allEvents()).find(({ game }) => game === event.game)!.event_id;
    this.journal.add(id);
    return id;
  }

  /**
   * RSVP changes trigger alert emails, and these environments can contain real people.
   * Stops the run if anyone but the test accounts would be emailed; returns a host who would not be.
   */
  async quietHost(testAccounts = [this.user.id]) {
    const alerts = await this.alerts();
    const others = [...alerts.rsvp_all, ...alerts.rsvp_all_debug].filter((id) => !testAccounts.includes(id));
    expect(others, "Stopped: these other players would be emailed about test RSVPs").toEqual([]);
    const { Groups } = await this.players();
    const host = Groups.host.find((id) => !testAccounts.includes(id) && !alerts.rsvp_hosted.includes(id));
    if (!host) throw new Error("Stopped: every other host would be emailed about test RSVPs");
    return host;
  }

  /** Days with no event, starting about two months out, as datetime-local values. */
  async unusedDates() {
    const used = new Set((await this.allEvents()).map(({ date }) => date.slice(0, 10)));
    return Array.from({ length: 60 }, (_, i) => new Date(Date.now() + (60 + i) * 86_400_000).toISOString().slice(0, 10))
      .filter((day) => !used.has(day))
      .map((day) => `${day}T18:00`);
  }

  /** Deletes the events in the journal, plus any other event carrying the test label. */
  async removeTestEvents() {
    const ids = this.journal.read();
    const leftover = (e: ExistingGameKnightEvent) => ids.includes(e.event_id) || e.game?.startsWith(LABEL);
    for (const { event_id } of (await this.allEvents()).filter(leftover)) {
      const response = await this.http.delete("/api/event", { params: { event_id } });
      expect(response.ok(), `Cleanup of ${event_id} failed: ${response.status()}`).toBe(true);
    }
    await expect
      .poll(async () => (await this.allEvents()).filter(leftover).length, { message: "Test events remain" })
      .toBe(0);
    this.journal.clear();
  }

  close = () => this.http.dispose();
}

type Journal = ReturnType<typeof journalFor>;
function journalFor(env: EnvName) {
  const file = journalFile(env);
  const read = (): string[] => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : []);
  return {
    read,
    add: (id: string) => writePrivateFile(file, JSON.stringify([...read(), id])),
    clear: () => fs.rmSync(file, { force: true }),
  };
}

/** User-entered fields by event ID. Pools are left out: the API recalculates them on every write. */
export function snapshot(events: ExistingGameKnightEvent[]) {
  return Object.fromEntries(
    events.map(({ player_pool, organizer_pool, attending, not_attending, ...rest }) => [
      rest.event_id,
      { ...rest, attending: [...attending].sort(), not_attending: [...not_attending].sort() },
    ])
  );
}
