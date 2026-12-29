import { lookToggleEnabled, setLook, useLook } from "../utilities/look";

/** Switches between the old and new site. Shown only where VITE_LOOK_TOGGLE is on. */
export default function LookToggle() {
  const look = useLook();
  if (!lookToggleEnabled()) return null;
  return (
    <button
      type="button"
      className="btn btn-dark border-light rounded-pill position-fixed bottom-0 start-0 m-3 shadow"
      style={{ zIndex: 1030 }}
      onClick={() => setLook(look === "table" ? "classic" : "table")}
    >
      {look === "table" ? "Switch to old look" : "Switch to new look"}
    </button>
  );
}
