import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { GameKnightEvent } from "../types/Events";
import { contractProblems } from "./contract";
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

type WritePath = "event" | "event/rsvp" | "player" | "player/self" | "alerts/player";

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
