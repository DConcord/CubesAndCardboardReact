import { useState } from "react";
import Alert from "react-bootstrap/Alert";
import useRsvp from "../components/useRsvp";
import { GameKnightEvent } from "../types/Events";
import { GameTutorials } from "../types/GameTutorials";
import { hasStarted, longDate } from "./dates";
import { DateBadge, GameArt, GameName, HowToPlay, Manage, ManageMenu, Meeple } from "./pieces";
import { listNames } from "./review";
import useViewer from "./useViewer";

export interface CardProps {
  event: GameKnightEvent;
  nameOf: (id: string) => string | undefined;
  tutorials: GameTutorials;
  playVideo: (videoCode: string) => void;
  showAdmin: boolean;
  manage: Manage;
}
interface UpcomingCardProps extends CardProps {
  /** The next game night gets a large card of its own */
  featured?: boolean;
  signIn?: () => void;
}

export default function UpcomingCard({ featured, signIn, ...props }: UpcomingCardProps) {
  const { event, nameOf } = props;
  const viewer = useViewer();
  const placeholder = event.format === "Placeholder";
  const hosting = viewer.signedIn && event.host === viewer.userId;
  const organizer = event.organizer ? nameOf(event.organizer) : undefined;
  const Title = featured ? "h1" : "h2";

  return (
    <article className={featured ? "event-card is-featured" : "event-card"}>
      <GameArt event={event}>
        <DateBadge date={event.date} />
      </GameArt>
      <div className="event-body">
        {featured && <div className="eyebrow">Next game night</div>}
        <div className="event-title">
          <Title>
            <GameName event={event} />
          </Title>
          <ManageMenu viewer={viewer} {...props} />
        </div>
        <div className="event-meta">
          {featured && <span>{longDate(event.date)}</span>}
          {!placeholder && <span>Hosted by {hosting ? "you" : nameOf(event.host) || "unknown"}</span>}
          {!placeholder && organizer && event.organizer !== event.host && (
            <span>Organized by {event.organizer === viewer.userId ? "you" : organizer}</span>
          )}
          <HowToPlay {...props} />
        </div>
        {placeholder ? <p className="event-line">Details coming soon</p> : <Seats event={event} nameOf={nameOf} />}
        <div className="event-answer">
          <Answer event={event} placeholder={placeholder} hosting={hosting} />
          {featured && !viewer.signedIn && !placeholder && signIn && (
            <button type="button" className="btn btn-primary" onClick={signIn}>
              Sign in to RSVP
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

function seatsLeft(event: GameKnightEvent) {
  if (event.format === "Open" || !event.total_spots) return null; // no seat limit
  return Math.max(0, event.total_spots - event.attending.length);
}

function Seats({ event, nameOf }: Pick<CardProps, "event" | "nameOf">) {
  const { userId } = useViewer();
  const left = seatsLeft(event);
  const names = (ids: string[]) =>
    ids
      .map((id) => ({ id, name: id === userId ? "you" : nameOf(id) || "unknown" }))
      .sort(
        (a, b) =>
          Number(a.id === userId) - Number(b.id === userId) ||
          Number(b.id === event.host) - Number(a.id === event.host) ||
          a.name.localeCompare(b.name)
      )
      .map(({ name }) => name);
  const going = listNames(names(event.attending));
  const status = event.status === "Cancelled" ? "" : left === null ? "Open table." : left ? `${left} ${left === 1 ? "seat" : "seats"} left.` : "All seats taken.";

  return (
    <div className="seats">
      <div className="meeples">
        {event.attending.map((id, i) => (
          <Meeple key={id} className={id === userId ? "is-you" : `seat-${i % 6}`} />
        ))}
        {event.status !== "Cancelled" &&
          Array.from({ length: left ?? 0 }, (_, i) => <Meeple key={`empty-${i}`} className="is-empty" />)}
      </div>
      <p className="event-line">
        <strong>{status}</strong>{" "}
        {event.status === "Cancelled" ? going && `${going} had signed up` : going || "No one yet"}
      </p>
      {event.format === "Open" && event.not_attending.length > 0 && event.status !== "Cancelled" && (
        <p className="event-line">Can't make it: {listNames(names(event.not_attending))}</p>
      )}
    </div>
  );
}

function Answer({ event, placeholder, hosting }: { event: GameKnightEvent; placeholder: boolean; hosting: boolean }) {
  const { isPlayer, userId } = useViewer();
  if (event.status === "Cancelled") return <span className="chip">Cancelled</span>;
  if (hosting) return <span className="chip">You're hosting</span>;
  if (hasStarted(event.date)) return <span className="chip">Started</span>;
  if (placeholder) return null;
  if (seatsLeft(event) === 0 && !event.attending.includes(userId)) return <span className="chip">Full</span>;
  return isPlayer ? <Rsvp event={event} /> : null;
}

function Rsvp({ event }: { event: GameKnightEvent }) {
  const { player_id, yesWaiting, noWaiting, handleYes, handleNo, rsvpError, setRsvpError } = useRsvp(event);
  const [changing, setChanging] = useState(false);
  const going = event.attending.includes(player_id);
  const notGoing = event.not_attending.includes(player_id);
  const waiting = yesWaiting || noWaiting;
  const invited =
    event.player_pool.includes(player_id) ||
    (event.organizer_pool?.includes(player_id) && event.organizer == "");
  const answer = going ? <span className="chip is-hot">You're in</span> : notGoing && <span className="chip">You can't make it</span>;

  if (!invited)
    return (
      <>
        {answer}
        {event.format !== "Private" && !going && (
          <p className="event-line">
            You have an earlier RSVP. Any seats still free open to you at midnight the Sunday before.
          </p>
        )}
      </>
    );

  const act = (save: () => void) => () => {
    setChanging(false);
    setRsvpError("");
    save();
  };
  const spinner = <span className="spinner-border spinner-border-sm" role="status" aria-label="Saving" />;
  return (
    <>
      {rsvpError && (
        <Alert variant="danger" className="w-100 mb-0" onClose={() => setRsvpError("")} dismissible>
          Your answer wasn't saved. {rsvpError}
        </Alert>
      )}
      {answer && !changing && !waiting ? (
        <>
          {answer}
          <button type="button" className="text-button" onClick={() => setChanging(true)}>
            Change
          </button>
        </>
      ) : (
        <>
          {/* Repeating the current answer clears it, so that button says so */}
          <button type="button" className="btn btn-primary" disabled={waiting} onClick={act(handleYes)}>
            {yesWaiting ? spinner : going ? "Clear my answer" : "I'm in"}
          </button>
          <button type="button" className="btn btn-outline-secondary" disabled={waiting} onClick={act(handleNo)}>
            {noWaiting ? spinner : notGoing ? "Clear my answer" : "Can't make it"}
          </button>
          {changing && (
            <button type="button" className="text-button" onClick={() => setChanging(false)}>
              Keep it
            </button>
          )}
        </>
      )}
    </>
  );
}
