import { useSyncExternalStore } from "react";

/** "classic" is the original site; "table" is the game-table redesign in src/table. */
export type Look = "classic" | "table";

const KEY = "look";
const listeners = new Set<() => void>();

/** Only environments that set VITE_LOOK_TOGGLE offer the new look. Everywhere else stays classic. */
export const lookToggleEnabled = () => import.meta.env.VITE_LOOK_TOGGLE === "true";

export function getLook(): Look {
  return lookToggleEnabled() && localStorage.getItem(KEY) === "table" ? "table" : "classic";
}

function applyLook() {
  // table.scss only takes effect while this attribute is present
  if (getLook() === "table") document.documentElement.dataset.look = "table";
  else delete document.documentElement.dataset.look;
}

export function setLook(look: Look) {
  localStorage.setItem(KEY, look);
  applyLook();
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export const useLook = () => useSyncExternalStore(subscribe, getLook);

applyLook();
