import { useSyncExternalStore } from "react";

/** "classic" is the original site; "table" is the game-table redesign in src/table. */
export type Look = "classic" | "table";

/** Trial colors for the new look, in the order the button steps through them. See table/palettes.scss. */
const PALETTES = ["green", "midnight", "plum", "charcoal"] as const;
export type Palette = (typeof PALETTES)[number];

/** What the events page shows: the real events, or one of the pages for when there are none. */
const EVENTS_VIEWS = ["real", "holiday", "everyday"] as const;
export type EventsView = (typeof EVENTS_VIEWS)[number];
// Not saved, so a refresh always brings the real events back
let eventsView: EventsView = "real";

const KEY = "look";
const PALETTE_KEY = "palette";
const listeners = new Set<() => void>();

/** Environments that set VITE_LOOK_TOGGLE open in the new look and can switch back. Everywhere else stays classic. */
export const lookToggleEnabled = () => import.meta.env.VITE_LOOK_TOGGLE === "true";

export function getLook(): Look {
  return lookToggleEnabled() && localStorage.getItem(KEY) !== "classic" ? "table" : "classic";
}

export const getPalette = (): Palette =>
  PALETTES.find((palette) => palette === localStorage.getItem(PALETTE_KEY)) ?? "green";

function applyLook() {
  // table.scss only takes effect while this attribute is present
  if (getLook() === "table") document.documentElement.dataset.look = "table";
  else delete document.documentElement.dataset.look;
  document.documentElement.dataset.palette = getPalette();
}

export function setLook(look: Look) {
  localStorage.setItem(KEY, look);
  applyLook();
  listeners.forEach((listener) => listener());
}

export function nextPalette() {
  localStorage.setItem(PALETTE_KEY, PALETTES[(PALETTES.indexOf(getPalette()) + 1) % PALETTES.length]);
  applyLook();
  listeners.forEach((listener) => listener());
}

export const getEventsView = (): EventsView => (lookToggleEnabled() ? eventsView : "real");

export function nextEventsView() {
  eventsView = EVENTS_VIEWS[(EVENTS_VIEWS.indexOf(eventsView) + 1) % EVENTS_VIEWS.length];
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export const useLook = () => useSyncExternalStore(subscribe, getLook);
export const usePalette = () => useSyncExternalStore(subscribe, getPalette);
export const useEventsView = () => useSyncExternalStore(subscribe, getEventsView);

applyLook();
