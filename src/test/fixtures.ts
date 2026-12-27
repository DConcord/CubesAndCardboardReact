import { ExistingGameKnightEvent } from "../types/Events";
import { PlayersGroups } from "../types/Players";

// Made-up people and IDs only: this repo is public.
export const NOW = new Date("2026-06-10T12:00:00-06:00");
export const FUTURE = "2026-06-20T18:00:00-06:00";
export const PAST = "2026-05-20T18:00:00-06:00";

export const PLAYERS = {
  Avery: "00000000-0000-4000-8000-000000000001",
  Blake: "00000000-0000-4000-8000-000000000002",
  Casey: "00000000-0000-4000-8000-000000000003",
  Drew: "00000000-0000-4000-8000-000000000004",
};
const { Avery, Blake, Casey, Drew } = PLAYERS;

export const playersGroups: PlayersGroups = {
  Users: Object.fromEntries(
    Object.entries(PLAYERS).map(([name, id]) => [
      id,
      { groups: ["player"], attrib: { given_name: name, email: `${name.toLowerCase()}@example.com` } },
    ])
  ),
  Groups: { player: [Avery, Blake, Casey, Drew], host: [Avery, Blake], organizer: [Avery], admin: [Avery] },
};

export function makeEvent(overrides: Partial<ExistingGameKnightEvent> = {}): ExistingGameKnightEvent {
  return {
    event_id: "10000000-0000-4000-8000-000000000001",
    event_type: "GameKnight",
    date: FUTURE,
    host: Blake,
    organizer: "",
    format: "Open",
    game: "Test Game",
    bgg_id: 1234,
    attending: [Blake],
    not_attending: [],
    player_pool: [Avery, Blake, Casey, Drew],
    organizer_pool: [Avery],
    ...overrides,
  };
}
