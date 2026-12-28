import { describe, expect, it } from "vitest";
import { makeEvent, PLAYERS, playersGroups } from "../test/fixtures";
import { GameKnightEvent, tbd_pics } from "../types/Events";
import { buildEventPayload, isEventFormValid, isFinalScoreValid, pickTbdPic } from "./eventForm";

const { Avery, Blake, Casey } = PLAYERS;

/** Fails the test if anything tries to change the event. */
function frozen(event: GameKnightEvent): GameKnightEvent {
  for (const value of Object.values(event)) if (Array.isArray(value)) value.forEach(Object.freeze), Object.freeze(value);
  return Object.freeze(event);
}

describe("isEventFormValid", () => {
  const valid = (overrides: Partial<GameKnightEvent>) =>
    isEventFormValid(makeEvent(overrides as any), playersGroups.Groups.host, "placeholder");

  it.each<[string, Partial<GameKnightEvent>]>([
    ["a named game", {}],
    ["a TBD game without a BGG ID", { game: "TBD", bgg_id: undefined }],
    ["a reserved event with two spots", { format: "Reserved", total_spots: 2 }],
    ["an open event without spots", { total_spots: undefined }],
  ])("accepts %s", (_name, overrides) => expect(valid(overrides)).toBe(true));

  it.each<[string, Partial<GameKnightEvent>]>([
    ["the placeholder date", { date: "placeholder" }],
    ["a cleared date", { date: "" }],
    ["a host outside the host group", { host: Casey }],
    ["no host", { host: "" }],
    ["a blank game", { game: "" }],
    ["a BGG ID of 0", { bgg_id: 0 }],
    ["a BGG ID that is not a number", { bgg_id: NaN }],
    ["a reserved event with one spot", { format: "Reserved", total_spots: 1 }],
  ])("rejects %s", (_name, overrides) => expect(valid(overrides)).toBe(false));
});

describe("isFinalScoreValid", () => {
  const valid = (...rows: [number, string, string][]) =>
    isFinalScoreValid(
      rows.map(([place, player, score]) => ({ place, player, score })),
      playersGroups.Users
    );

  it("accepts ties and a score of 0", () => expect(valid([1, Blake, "0"], [1, Casey, "0"])).toBe(true));
  it("rejects a place of 0", () => expect(valid([0, Blake, "5"])).toBe(false));
  it("rejects a missing score", () => expect(valid([1, Blake, ""])).toBe(false));
  it("rejects an unknown player", () => expect(valid([1, "someone", "5"])).toBe(false));
  it("rejects the same player twice", () => expect(valid([1, Blake, "5"], [2, Blake, "4"])).toBe(false));
});

describe("pickTbdPic", () => {
  it("never picks one in use, at either end of the random range", () => {
    const [first, second, ...others] = tbd_pics;
    const last = others.pop()!;
    expect(pickTbdPic([first, undefined], () => 0)).toBe(second);
    expect(pickTbdPic([last], () => 0.999999)).toBe(tbd_pics[tbd_pics.length - 2]);
  });
});

describe("buildEventPayload", () => {
  it("never changes the form, so a failed save can be retried", () => {
    const form = frozen(
      makeEvent({ game: "TBD", refresh_image: true, finalScore: [{ place: "1", player: Blake, score: "9" }] as any })
    );
    for (const task of ["Create", "Clone", "Modify", "Restore"] as const)
      expect(buildEventPayload(form, task)).toEqual(buildEventPayload(form, task));
  });

  it("keeps the ID except when cloning", () => {
    expect(buildEventPayload(makeEvent(), "Restore").event_id).toBe(makeEvent().event_id);
    expect(buildEventPayload(makeEvent(), "Clone")).not.toHaveProperty("event_id");
  });

  it("keeps attendees when a failed migration is retried", () => {
    const names = { Avery, Blake, Casey };
    const form = frozen(
      makeEvent({ host: "Blake", organizer: "Avery", attending: ["Blake", "Left the group"], not_attending: ["Casey"] })
    );
    buildEventPayload(form, "Migrate", names); // the first attempt fails
    expect(buildEventPayload(form, "Migrate", names)).toMatchObject({
      host: Blake,
      organizer: Avery,
      attending: [Blake],
      not_attending: [Casey],
      migrated: true,
    });
  });

  it("sends only the score fields the API accepts", () => {
    const form = makeEvent({ finalScore: [{ place: 1, player: Blake, score: "9", old_field: "x" }] as any });
    expect(buildEventPayload(form, "Modify").finalScore).toEqual([{ place: 1, player: Blake, score: "9" }]);
  });

  it("turns an unreadable place into 0", () => {
    const form = makeEvent({ finalScore: [{ place: "first", player: Blake, score: "9" }] as any });
    expect(buildEventPayload(form, "Modify").finalScore).toEqual([{ place: 0, player: Blake, score: "9" }]);
  });
});
