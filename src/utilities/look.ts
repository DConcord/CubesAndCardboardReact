import { useSyncExternalStore } from "react";

/** "classic" is the original site; "table" is the game-table redesign in src/table. */
export type Look = "classic" | "table";

/** Trial colors for the new look, in the order the button steps through them. See table/palettes.scss. */
const PALETTES = ["green", "midnight", "plum", "charcoal"] as const;
export type Palette = (typeof PALETTES)[number];

const KEY = "look";
const PALETTE_KEY = "palette";
const listeners = new Set<() => void>();

/** Only environments that set VITE_LOOK_TOGGLE offer the new look. Everywhere else stays classic. */
export const lookToggleEnabled = () => import.meta.env.VITE_LOOK_TOGGLE === "true";

export function getLook(): Look {
  return lookToggleEnabled() && localStorage.getItem(KEY) === "table" ? "table" : "classic";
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

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export const useLook = () => useSyncExternalStore(subscribe, getLook);
export const usePalette = () => useSyncExternalStore(subscribe, getPalette);

applyLook();
