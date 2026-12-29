import { isHolidaySeason } from "./dates";
import { GameArt, gameTitle } from "./pieces";
import usePastEvents from "./usePastEvents";

/**
 * Shown when this person has no upcoming events they can see. Others may still have some,
 * so the words must never claim that nothing is scheduled.
 */
export function NoEvents({
  signedIn,
  signIn,
  holiday = isHolidaySeason(),
}: {
  signedIn: boolean;
  signIn?: () => void;
  holiday?: boolean;
}) {
  return (
    <section className={`no-events ${holiday ? "is-holiday" : ""} ${signedIn ? "" : "is-full"}`}>
      <div className="no-events-art" />
      <div className="no-events-text">
        <h1>{holiday ? "The table is resting for the holidays" : "The next game is still in the box"}</h1>
        <p>
          {holiday
            ? "Check back soon. The next game night will show up right here."
            : "New game nights are on the way. Check back soon to see what hits the table next."}
        </p>
        {!signedIn && signIn && (
          <>
            <button type="button" className="btn btn-primary" onClick={signIn}>
              Sign in
            </button>
            <p className="small">Sign in to RSVP and see past games.</p>
          </>
        )}
      </div>
    </section>
  );
}

/** Signed-in people only */
export function LastOnTheTable() {
  const played = usePastEvents().events.filter(({ status, format }) => status !== "Cancelled" && format !== "Placeholder");
  if (!played.length) return null;
  return (
    <section className="last-played">
      <h2>Last on the table</h2>
      <div className="last-played-row">
        {played.slice(0, 6).map((event) => (
          <div key={event.event_id}>
            <GameArt event={event} />
            <h3>{gameTitle(event)}</h3>
          </div>
        ))}
      </div>
    </section>
  );
}
