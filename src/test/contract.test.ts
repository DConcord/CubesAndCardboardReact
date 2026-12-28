import { describe, expect, it } from "vitest";
import { GameKnightEvent, ManagedEventTask } from "../types/Events";
import { buildEventPayload } from "../utilities/eventForm";
import { contractProblems, queryProblems } from "./contract";
import { makeEvent, PAST, PLAYERS } from "./fixtures";

describe("The pinned contract", () => {
  it("rejects what the API would reject", () => {
    const event = makeEvent();
    expect(contractProblems("PUT", "event", event)).toEqual([]);
    expect(contractProblems("PUT", "event", { ...event, surprise: 1 })).toEqual([
      "PUT /event body must NOT have additional properties surprise",
    ]);
    expect(contractProblems("PUT", "event", { ...event, finalScore: [{ place: "1", player: "x", score: "1" }] })).toEqual([
      "PUT /event /finalScore/0/place must be integer",
    ]);
    expect(contractProblems("PUT", "event", { ...event, host: undefined })).toHaveLength(1);
    for (const date of ["", "tomorrow", "2026-06-20T18:00:00DEFAULT"])
      expect(contractProblems("PUT", "event", { ...event, date })).toHaveLength(1);
    for (const date of ["2026-06-20T18:00", "2026-06-20T18:00:00-06:00"])
      expect(contractProblems("PUT", "event", { ...event, date })).toEqual([]);
  });
});

// The real requests are checked in RsvpFooter.test.tsx. These prove that a bad one would be caught
describe("RSVP requests the API rejects", () => {
  const rsvp = { event_id: makeEvent().event_id, user_id: PLAYERS.Casey, rsvp: "attending" };
  const bad: [string, Record<string, string>][] = [
    ["an unknown answer", { ...rsvp, rsvp: "maybe" }],
    ["a missing answer", { event_id: rsvp.event_id, user_id: rsvp.user_id }],
    ["an extra field", { ...rsvp, surprise: "1" }],
    ["an ID that is not a UUID", { ...rsvp, user_id: "Casey" }],
  ];

  it("accepts a correct one", () => {
    expect(contractProblems("POST", "event/rsvp", rsvp)).toEqual([]);
    expect(queryProblems("DELETE", "event/rsvp", rsvp)).toEqual([]);
  });
  it.each(bad)("adding with %s", (_name, sent) =>
    expect(contractProblems("POST", "event/rsvp", sent)).toHaveLength(1)
  );
  it.each(bad)("removing with %s", (_name, sent) =>
    expect(queryProblems("DELETE", "event/rsvp", sent)).toHaveLength(1)
  );
});

it("follows references to shared schemas", () => {
  expect(contractProblems("POST", "players/import", [PLAYERS.Casey])).toEqual([]);
  expect(contractProblems("POST", "players/import", [1])).toHaveLength(1);
});

describe("Event requests the API accepts", () => {
  const { Blake, Casey } = PLAYERS;
  const events: Record<string, Partial<GameKnightEvent>> = {
    "a named game": { pic_url: "https://example.com/pic.png", tbd_pic: "Game_TBD_17.jpeg", refresh_image: true },
    "a TBD game": { game: "TBD", tbd_pic: "Game_TBD_17.jpeg", refresh_image: true },
    "a reserved event": { format: "Reserved", total_spots: 4, open_rsvp_eligibility: true },
    "a private event": { format: "Private", player_pool: [Blake] },
    "a cancelled event": { status: "Cancelled" },
    "empty numbers": { game: "TBD", bgg_id: null, total_spots: null } as any,
    "old final scores": { date: PAST, finalScore: [{ place: "1", player: Casey, score: "42" }] as any },
  };
  const requests: [ManagedEventTask, string][] = [
    ["Create", "POST"],
    ["Clone", "POST"],
    ["Restore", "POST"],
    ["Modify", "PUT"],
  ];
  for (const [task, method] of requests)
    it.each(Object.keys(events))(`${task}: %s`, (name) => {
      const body = buildEventPayload(makeEvent(events[name] as any), task);
      expect(contractProblems(method, "event", body)).toEqual([]);
    });
});
