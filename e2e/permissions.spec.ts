import { LABEL, openSignedIn, snapshot, TestApi } from "./api";
import { ENVIRONMENTS } from "./environments";
import { expect, test } from "./test";

// Proves that the API itself refuses what a player may not do; hiding a button is not protection.
// Every forbidden request is chosen to do no lasting harm if it were wrongly allowed.

const run = `${LABEL}${Date.now().toString(36)}]`;
const NOBODY = "00000000-0000-4000-8000-000000000000";
const UNUSED_BGG_ID = 999999999;

let admin: TestApi;
let player: TestApi;
let before: ReturnType<typeof snapshot> | undefined;
let dates: string[];
let openId: string; // hosted by someone else
let privateId: string; // the player is not invited
let hostedId: string; // hosted by the player

test.beforeAll(async ({ browser, env }) => {
  player = await TestApi.connect(env, browser, "player");
  admin = await TestApi.connect(env, browser);
  expect(player.user.groups, "The player login must not have admin rights").toEqual(["player"]);

  const host = await admin.quietHost([admin.user.id, player.user.id]);
  await admin.removeTestEvents(); // left by an interrupted run
  before = snapshot(await admin.allEvents());
  dates = await admin.unusedDates();

  openId = await admin.createEvent({ game: `${run} Open`, date: dates[0], host });
  privateId = await admin.createEvent({
    game: `${run} Private`,
    date: dates[1],
    host,
    format: "Private",
    player_pool: [admin.user.id],
  });
  hostedId = await admin.createEvent({ game: `${run} Hosted`, date: dates[2], host: player.user.id });
});

test.afterAll(async () => {
  try {
    if (!before) return; // stopped before anything was written
    await admin.removeTestEvents();
    expect(snapshot(await admin.allEvents()), "Existing events changed during the run").toEqual(before);
  } finally {
    await admin?.close();
    await player?.close();
  }
});

/** The event as the form would send it back, without fields the API does not accept. */
async function eventBody(id: string) {
  const { tbd_pic, ...event } = await admin.event(id);
  return { ...event, ...(tbd_pic && { tbd_pic }) };
}

type Call = { method: string; path: string; params?: Record<string, string>; data?: () => unknown };
const adminOnly: Record<string, Call> = {
  "create an event": {
    method: "POST",
    path: "event",
    data: () => ({
      event_type: "GameKnight",
      format: "Open",
      organizer: "",
      attending: [],
      not_attending: [],
      player_pool: [],
      game: `${run} Forbidden`,
      date: dates[3],
      host: player.user.id,
    }),
  },
  "see everyone's alert settings": { method: "GET", path: "alerts" },
  "see the activity logs": { method: "GET", path: "activitylogs" },
  "add a player": {
    method: "POST",
    path: "player",
    // The email is taken, so nobody could be created
    data: () => ({ given_name: "E2E", email: admin.user.email, groups: ["player"] }),
  },
  "edit a player": {
    method: "PUT",
    path: "player",
    data: () => ({ user_id: NOBODY, given_name: "E2E", email: "e2e@example.invalid", groups: ["admin"] }),
  },
  "import players": { method: "POST", path: "players/import", data: () => [NOBODY] },
  "edit a tutorial": {
    method: "PUT",
    path: "gametutorial",
    data: () => ({ bgg_id: UNUSED_BGG_ID, game: run, type: "video", content: "e2e" }),
  },
  "delete a tutorial": { method: "DELETE", path: "gametutorial", params: { bgg_id: String(UNUSED_BGG_ID) } },
};

const send = (api: TestApi, { method, path, params, data }: Call) =>
  api.http.fetch(`/api/${path}`, { method, params, data: data?.() });

/** 401 "Not authorized" comes from the API's own check; other text means the request never got that far. */
async function expectRefused(call: Call) {
  const response = await send(player, call);
  const text = await response.text();
  expect(response.status(), text.slice(0, 200)).toBe(401);
  expect(JSON.parse(text)).toEqual({ message: "Not authorized" });
}

for (const [action, call] of Object.entries(adminOnly))
  test(`player cannot ${action}`, async () => {
    await expectRefused(call);
  });

test("player cannot change or delete someone else's event", async () => {
  const original = snapshot([await admin.event(openId)]);
  const changed = { ...(await eventBody(openId)), game: `${run} Hijacked` };
  await expectRefused({ method: "PUT", path: "event", data: () => changed });
  await expectRefused({ method: "DELETE", path: "event", params: { event_id: openId } });
  expect(snapshot([await admin.event(openId)])).toEqual(original);
});

test("player cannot act as another player", async () => {
  const other = admin.user.id;
  const rsvp = { event_id: openId, user_id: other, rsvp: "attending" };
  await expectRefused({ method: "POST", path: "event/rsvp", data: () => rsvp });
  await expectRefused({ method: "DELETE", path: "event/rsvp", params: rsvp });
  await expectRefused({ method: "GET", path: "alerts/player", params: { user_id: other } });
  await expectRefused({
    method: "PUT",
    path: "alerts/player",
    data: () => ({ user_id: other, alert_subscriptions: {} }),
  });
  await expectRefused({
    method: "PUT",
    path: "player/self",
    data: () => ({ user_id: other, given_name: "E2E", email: "e2e@example.invalid", accessToken: "invalid" }),
  });
  expect((await admin.event(openId)).attending).toEqual([]);
});

test("player sees only names, even when asking for the full player list", async () => {
  const response = await player.http.get("/api/players", { params: { refresh: "yes" } });
  expect(response.status()).toBe(200);
  const { Users } = await response.json();
  const fields = new Set(Object.values<any>(Users).flatMap(({ attrib }) => Object.keys(attrib)));
  expect([...fields].filter((name) => !["given_name", "custom:prev_sub"].includes(name))).toEqual([]);
});

test("player cannot see or join a private event without an invitation", async () => {
  const visible = (await player.allEvents()).map(({ event_id }) => event_id);
  expect(visible).toContain(openId);
  expect(visible).not.toContain(privateId);
  const response = await player.http.post("/api/event/rsvp", {
    data: { event_id: privateId, user_id: player.user.id, rsvp: "attending" },
  });
  expect(response.ok()).toBe(false);
  expect((await admin.event(privateId)).attending).toEqual([]);
});

test("player can RSVP for themselves", async () => {
  const rsvp = { event_id: openId, user_id: player.user.id, rsvp: "attending" };
  expect((await player.http.post("/api/event/rsvp", { data: rsvp })).status()).toBe(201);
  expect((await admin.event(openId)).attending).toEqual([player.user.id]);
  expect((await player.http.delete("/api/event/rsvp", { params: rsvp })).status()).toBe(201);
  expect((await admin.event(openId)).attending).toEqual([]);
});

test("a host can rename their own event, but not reschedule, cancel or hand it over", async () => {
  const original = await eventBody(hostedId);
  const game = `${run} Renamed`;
  const response = await player.http.put("/api/event", {
    data: { ...original, game, date: dates[4], status: "Cancelled", format: "Private", host: admin.user.id },
  });
  expect(response.status(), await response.text()).toBe(201);
  const { date, status, format, host, ...rest } = await admin.event(hostedId);
  expect(rest.game).toBe(game);
  expect({ date, status, format, host }).toEqual({
    date: original.date,
    status: original.status,
    format: original.format,
    host: original.host,
  });
});

test("nothing is available without signing in", async ({ playwright, env }) => {
  const { url } = ENVIRONMENTS[env];
  const http = await playwright.request.newContext({ baseURL: url, extraHTTPHeaders: { Origin: url } });
  try {
    const calls = [
      ...Object.values(adminOnly),
      { method: "GET", path: "events" },
      { method: "GET", path: "players" },
      { method: "DELETE", path: "event", params: { event_id: NOBODY } },
    ];
    for (const { method, path, params, data } of calls as Call[]) {
      const response = await http.fetch(`/api/${path}`, { method, params, data: data?.() });
      expect(response.status(), `${method} ${path}`).toBe(401);
    }
  } finally {
    await http.dispose();
  }
});

test("the site hides admin features from players", async ({ page, env }) => {
  await openSignedIn(env, page);
  await expect(page.getByText(`${run} Open`, { exact: true })).toBeVisible();
  await expect(page.getByText(`${run} Private`)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Create Event" })).toHaveCount(0);
  await page.goto("/logs");
  await expect(page).toHaveURL(ENVIRONMENTS[env].url + "/");
});
