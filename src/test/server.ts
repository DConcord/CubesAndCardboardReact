import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { GameKnightEvent } from "../types/Events";
import { contractProblems, queryProblems } from "./contract";
import { playersGroups } from "./fixtures";

export const API = "https://api.test.invalid";

export const server = setupServer(
  http.get(`${API}/players_groups.json`, () => HttpResponse.json(playersGroups)),
  http.get(`${API}/game_tutorials.json`, () => HttpResponse.json({})),
  http.get(`${API}/events.json`, () => HttpResponse.json([])),
  http.get(`${API}/api/events`, () => HttpResponse.json([]))
);

export function serveEvents(events: GameKnightEvent[]) {
  server.use(
    http.get(`${API}/events.json`, () => HttpResponse.json(events)),
    http.get(`${API}/api/events`, () => HttpResponse.json(events))
  );
}

export type CapturedRequest = { method: string; query: Record<string, string>; body: any };

/** Requests the real API would reject. setup.ts fails any test that sends one. */
export const rejectedByContract: string[] = [];
server.events.on("request:start", ({ request: { method, url, headers } }) => {
  const { pathname, searchParams } = new URL(url);
  if (!pathname.startsWith("/api/")) return; // public files, read straight from S3
  rejectedByContract.push(...queryProblems(method, pathname.slice("/api/".length), Object.fromEntries(searchParams)));
  if (["POST", "PUT"].includes(method) && !headers.get("Content-Type")?.startsWith("application/json"))
    rejectedByContract.push(`${method} ${pathname} must be sent as application/json`);
});

type WritePath = "event" | "event/rsvp" | "player" | "player/self" | "players/import" | "alerts/player" | "gametutorial";

/** Records every write to `path`, checks it against the API contract, and answers with `status` and `reply`. */
export function captureWrites(path: WritePath, status = 200, reply: string | object = "ok") {
  const requests: CapturedRequest[] = [];
  server.use(
    http.all(`${API}/api/${path}`, async ({ request }) => {
      if (request.method === "GET") return; // left to the other handlers
      const text = await request.text();
      const body = text ? JSON.parse(text) : undefined;
      const { method, url } = request;
      requests.push({ method, query: Object.fromEntries(new URL(url).searchParams), body });
      rejectedByContract.push(...(contractProblems(method, path, body ?? null) ?? []));
      return HttpResponse.json(typeof reply === "string" ? { message: reply } : reply, { status });
    })
  );
  return requests;
}
