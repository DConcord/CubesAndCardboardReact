import {
  lookToggleEnabled,
  nextEventsView,
  nextPalette,
  setLook,
  useEventsView,
  useLook,
  usePalette,
} from "../utilities/look";

const pill = "btn btn-dark border-light rounded-pill shadow";

/**
 * Switches between the old and new site. In the new one, also steps through the trial colors and the pages
 * for when there are no events. Shown only where VITE_LOOK_TOGGLE is on.
 */
export default function LookToggle() {
  const look = useLook();
  const palette = usePalette();
  const eventsView = useEventsView();
  if (!lookToggleEnabled()) return null;
  return (
    <div className="position-fixed bottom-0 start-0 m-3 d-flex flex-wrap gap-2 pe-none" style={{ zIndex: 1030 }}>
      <button type="button" className={`${pill} pe-auto`} onClick={() => setLook(look === "table" ? "classic" : "table")}>
        {look === "table" ? "Switch to old look" : "Switch to new look"}
      </button>
      {look === "table" && (
        <>
          <button type="button" className={`${pill} pe-auto`} onClick={nextPalette}>
            Colors: <span className="text-capitalize">{palette}</span>
          </button>
          <button type="button" className={`${pill} pe-auto`} onClick={nextEventsView}>
            Events: <span className="text-capitalize">{eventsView}</span>
          </button>
        </>
      )}
    </div>
  );
}
