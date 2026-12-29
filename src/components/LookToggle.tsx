import { useEffect, useRef, useState } from "react";
import { mdiClose, mdiTune } from "@mdi/js";
import Icon from "./Icon";
import {
  lookToggleEnabled,
  nextEventsView,
  nextPalette,
  setLook,
  useEventsView,
  useLook,
  usePalette,
} from "../utilities/look";

const pill = "btn btn-dark border-light rounded-pill shadow pe-auto";
const CLOSE_AFTER = 6000;

/**
 * Switches between the old and new site. In the new one, also steps through the trial colors and the pages
 * for when there are no events. Shown only where VITE_LOOK_TOGGLE is on.
 * On phones the buttons stay behind one small button, and hide again after a few idle seconds or a tap elsewhere.
 */
export default function LookToggle() {
  const look = useLook();
  const palette = usePalette();
  const eventsView = useEventsView();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    let timer = setTimeout(close, CLOSE_AFTER);
    const onTap = (event: Event) => {
      clearTimeout(timer);
      if (box.current?.contains(event.target as Node)) timer = setTimeout(close, CLOSE_AFTER);
      else close();
    };
    document.addEventListener("click", onTap, true);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("click", onTap, true);
    };
  }, [open]);

  if (!lookToggleEnabled()) return null;
  return (
    <div
      ref={box}
      className="position-fixed bottom-0 start-0 m-3 d-flex flex-column align-items-start gap-2 pe-none"
      style={{ zIndex: 1030 }}
    >
      <div className={`${open ? "d-flex" : "d-none d-sm-flex"} flex-column flex-sm-row align-items-start gap-2`}>
        <button type="button" className={pill} onClick={() => setLook(look === "table" ? "classic" : "table")}>
          {look === "table" ? "Switch to old look" : "Switch to new look"}
        </button>
        {look === "table" && (
          <>
            <button type="button" className={pill} onClick={nextPalette}>
              Colors: <span className="text-capitalize">{palette}</span>
            </button>
            <button type="button" className={pill} onClick={nextEventsView}>
              Events: <span className="text-capitalize">{eventsView}</span>
            </button>
          </>
        )}
      </div>
      <button
        type="button"
        className={`${pill} d-sm-none p-0 d-grid`}
        style={{ width: 44, height: 44, placeItems: "center" }}
        aria-label="Preview options"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Icon path={open ? mdiClose : mdiTune} size={0.9} />
      </button>
    </div>
  );
}
