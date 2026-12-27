import fs from "node:fs";
import { APIRequestContext, Browser, expect, Page, request } from "@playwright/test";
import { JOURNAL_FILE, readUser, SANDBOX_URL, SESSION_FILE, User, writePrivateFile } from "./sandbox";
import type { ExistingGameKnightEvent } from "../src/types/Events";
import type { AllEmailAlertPreferences, PlayersGroups } from "../src/types/Players";

export const LABEL = "[E2E ";

/** Opens a page and waits until the app has restored (and if needed renewed) the saved login. */
export async function openSignedIn(page: Page, path = "/"): Promise<User> {
  await page.goto(path);
  await expect(
    page.getByText(/^Hello, /),
    "Not signed in. The saved session is missing or expired: run `npm run e2e:login`"
  ).toBeVisible();
  const items = await page.evaluate(() => Object.entries(localStorage).map(([name, value]) => ({ name, value })));
  return readUser(items)!;
}

/** Direct access to the sandbox API, used for safety checks, verification and cleanup. */
export class SandboxApi {
  private constructor(private http: APIRequestContext, readonly user: User) {}

  static async connect(browser: Browser) {
    if (!fs.existsSync(SESSION_FILE)) throw new Error("No saved session: run `npm run e2e:login`");
    const page = await browser.newPage({ storageState: SESSION_FILE, baseURL: SANDBOX_URL });
    try {
      const user = await openSignedIn(page);
      const http = await request.newContext({
        baseURL: SANDBOX_URL,
        // The API rejects requests that do not name the site they came from, as a browser would
        extraHTTPHeaders: {
          Authorization: `Bearer ${user.idToken}`,
          Origin: SANDBOX_URL,
          Referer: `${SANDBOX_URL}/`,
        },
      });
      return new SandboxApi(http, user);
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

  /** Deletes the given test events, plus any other event carrying the test label. */
  async removeTestEvents(ids: string[]) {
    const leftover = (e: ExistingGameKnightEvent) => ids.includes(e.event_id) || e.game?.startsWith(LABEL);
    for (const { event_id } of (await this.allEvents()).filter(leftover)) {
      const response = await this.http.delete("/api/event", { params: { event_id } });
      expect(response.ok(), `Cleanup of ${event_id} failed: ${response.status()}`).toBe(true);
    }
    await expect
      .poll(async () => (await this.allEvents()).filter(leftover).length, { message: "Test events remain in sandbox" })
      .toBe(0);
    journal.clear();
  }

  close = () => this.http.dispose();
}

export const journal = {
  read: (): string[] => (fs.existsSync(JOURNAL_FILE) ? JSON.parse(fs.readFileSync(JOURNAL_FILE, "utf8")) : []),
  add: (id: string) => writePrivateFile(JOURNAL_FILE, JSON.stringify([...journal.read(), id])),
  clear: () => fs.rmSync(JOURNAL_FILE, { force: true }),
};

/** User-entered fields by event ID. Pools are left out: the API recalculates them on every write. */
export function snapshot(events: ExistingGameKnightEvent[]) {
  return Object.fromEntries(
    events.map(({ player_pool, organizer_pool, attending, not_attending, ...rest }) => [
      rest.event_id,
      { ...rest, attending: [...attending].sort(), not_attending: [...not_attending].sort() },
    ])
  );
}
