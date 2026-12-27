import fs from "node:fs";
import { APIRequestContext, Browser, expect, Page, request } from "@playwright/test";
import { ENVIRONMENTS, EnvName, journalFile, readUser, sessionFile, User, writePrivateFile } from "./environments";
import type { ExistingGameKnightEvent } from "../src/types/Events";
import type { AllEmailAlertPreferences, PlayersGroups } from "../src/types/Players";

export const LABEL = "[E2E ";

/** Opens a page and waits until the app has restored (and if needed renewed) the saved login. */
export async function openSignedIn(env: EnvName, page: Page, path = "/"): Promise<User> {
  // Start at the home page: while the app renews an expired token, protected pages redirect there
  await page.goto("/");
  await expect(
    page.getByText(/^Hello, /),
    "Not signed in. The saved session may have expired: run `npm run e2e:login`"
  ).toBeVisible();
  if (path !== "/") {
    await page.goto(path);
    await expect(page.getByText(/^Hello, /)).toBeVisible();
  }
  const items = await page.evaluate(() => Object.entries(localStorage).map(([name, value]) => ({ name, value })));
  return readUser(env, items)!;
}

/** Direct access to the API, used for safety checks, verification and cleanup. */
export class TestApi {
  private constructor(private http: APIRequestContext, readonly user: User, readonly journal: Journal) {}

  static async connect(env: EnvName, browser: Browser) {
    const { url } = ENVIRONMENTS[env];
    if (!fs.existsSync(sessionFile(env))) throw new Error("No saved session: run `npm run e2e:login`");
    const page = await browser.newPage({ storageState: sessionFile(env), baseURL: url });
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
