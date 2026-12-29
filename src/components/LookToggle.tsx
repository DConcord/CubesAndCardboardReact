import { lookToggleEnabled, nextPalette, setLook, useLook, usePalette } from "../utilities/look";

/** Switches between the old and new site, and the new site's trial colors. Shown only where VITE_LOOK_TOGGLE is on. */
export default function LookToggle() {
  const look = useLook();
  const palette = usePalette();
  if (!lookToggleEnabled()) return null;
  return (
    <div className="position-fixed bottom-0 start-0 m-3 d-flex gap-2" style={{ zIndex: 1030 }}>
      <button
        type="button"
        className="btn btn-dark border-light rounded-pill shadow"
        onClick={() => setLook(look === "table" ? "classic" : "table")}
      >
        {look === "table" ? "Switch to old look" : "Switch to new look"}
      </button>
      {look === "table" && (
        <button type="button" className="btn btn-dark border-light rounded-pill shadow" onClick={nextPalette}>
          Colors: <span className="text-capitalize">{palette}</span>
        </button>
      )}
    </div>
  );
}
