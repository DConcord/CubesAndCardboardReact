import { GameKnightEvent } from "../types/Events";

type Leader = { names: string; count: number };

/** The most frequent names, or undefined when nothing stands out. */
export function leader(names: string[]): Leader | undefined {
  const counts = new Map<string, number>();
  names.forEach((name) => counts.set(name, (counts.get(name) ?? 0) + 1));
  const count = Math.max(0, ...counts.values());
  const top = [...counts].filter(([, n]) => n === count).map(([name]) => name);
  if (!count || top.length > 3) return undefined;
  return { names: listNames(top), count };
}

export function listNames(names: string[]) {
  if (names.length < 2) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

export const winnersOf = ({ finalScore }: GameKnightEvent) =>
  (finalScore ?? []).filter(({ place }) => place === 1).map(({ player }) => player);

/** Totals for one year. Pass only events the viewer can see. */
export function reviewYear(events: GameKnightEvent[], nameOf: (id: string) => string | undefined) {
  const played = events.filter(({ status, format }) => status !== "Cancelled" && format !== "Placeholder");
  const known = (ids: string[]) => ids.map(nameOf).filter((name): name is string => !!name);
  return {
    nights: played.length,
    game: leader(played.map(({ game }) => game).filter((game) => game !== "TBD")),
    wins: leader(known(played.flatMap(winnersOf))),
    attendance: leader(known(played.flatMap(({ attending }) => attending))),
  };
}
