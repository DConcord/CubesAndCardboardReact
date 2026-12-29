import { GameKnightEvent } from "../types/Events";
import { PlayersGroups } from "../types/Players";

export interface Viewer {
  signedIn: boolean;
  userId: string;
  isAdmin: boolean;
}

/** Whether this person may know the event exists. Every list, count and summary must go through this. */
export function canSeeEvent(event: GameKnightEvent, { signedIn, userId, isAdmin }: Viewer) {
  if (event.format !== "Private") return true;
  return signedIn && (isAdmin || event.player_pool.includes(userId));
}

/** Looks up a first name, following players whose account ID changed. */
export function playerNamer(players?: PlayersGroups) {
  const users = players?.Users ?? {};
  const byPreviousId = Object.fromEntries(
    Object.values(users)
      .filter(({ attrib }) => attrib["custom:prev_sub"])
      .map((player) => [player.attrib["custom:prev_sub"], player])
  );
  return (id: string): string | undefined => (users[id] ?? byPreviousId[id])?.attrib.given_name;
}
