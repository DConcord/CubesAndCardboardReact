import { lazy, Suspense, useState } from "react";
import Modal from "react-bootstrap/Modal";
import { mdiChevronDown, mdiTrophyOutline } from "@mdi/js";
import Icon from "../components/Icon";
import { shortDate, yearOf } from "./dates";
import { GameArt, GameName, HowToPlay, ManageMenu } from "./pieces";
import { listNames, reviewYear, winnersOf } from "./review";
import { CardProps } from "./UpcomingCard";
import usePastEvents from "./usePastEvents";
import useViewer from "./useViewer";

const EventsSummaryModal = lazy(() => import("../components/EventsSummary"));

export default function PastGames(props: Omit<CardProps, "event">) {
  const { nameOf, showAdmin } = props;
  const { isAdmin } = useViewer();
  const { events, isLoading, isError } = usePastEvents();
  const [chosenYear, setChosenYear] = useState("");
  const [showSummary, setShowSummary] = useState(false);

  if (isLoading) return <p role="status">Loading past games...</p>;
  if (isError) return <p role="alert">Past games didn't load. Refresh the page to try again.</p>;
  if (!events.length) return <p>No past games yet.</p>;

  const years = [...new Set(events.map(({ date }) => yearOf(date)))];
  const year = years.includes(chosenYear) ? chosenYear : years[0];
  const shown = events.filter(({ date }) => yearOf(date) === year);
  const { nights, game, wins, attendance } = reviewYear(shown, nameOf);
  const times = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

  return (
    <>
      <div className="year-picker" role="group" aria-label="Year">
        {years.map((y) => (
          <button
            key={y}
            type="button"
            className={y === year ? "btn btn-primary" : "btn btn-outline-secondary"}
            aria-pressed={y === year}
            onClick={() => setChosenYear(y)}
          >
            {y}
          </button>
        ))}
      </div>
      <section className="review">
        <div className="review-head">
          <h1>{year} in review</h1>
          {isAdmin && showAdmin && (
            <button type="button" className="text-button" onClick={() => setShowSummary(true)}>
              Full summary
            </button>
          )}
        </div>
        <Stat value={times(nights, "night")} label="of games" />
        {game && game.count > 1 && <Stat value={game.names} label={`most played, ${times(game.count, "time")}`} />}
        {wins && <Stat value={wins.names} label={`most wins, ${wins.count}`} />}
        {attendance && <Stat value={attendance.names} label={`best attendance, ${times(attendance.count, "night")}`} />}
      </section>
      <div className="shelf">
        {shown.map((event) => (
          <PastTile key={event.event_id} event={event} {...props} />
        ))}
      </div>
      <Modal show={showSummary} onHide={() => setShowSummary(false)}>
        <Suspense fallback={<>...</>}>
          <EventsSummaryModal close={() => setShowSummary(false)} gameKnightEvents={shown} year={year} />
        </Suspense>
      </Modal>
    </>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="stat">
      <strong>{value}</strong>
      <div>{label}</div>
    </div>
  );
}

function PastTile(props: CardProps) {
  const { event, nameOf } = props;
  const viewer = useViewer();
  const cancelled = event.status === "Cancelled";
  const winners = listNames(winnersOf(event).map((id) => nameOf(id) || "Unknown"));
  const players = listNames(event.attending.map((id) => nameOf(id) || "unknown").sort());

  return (
    <article className="past-tile">
      <GameArt event={event} />
      <div className="event-title">
        <h2>
          <GameName event={event} />
        </h2>
        <ManageMenu viewer={viewer} {...props} />
      </div>
      <div className="past-date">{shortDate(event.date)}</div>
      <details>
        <summary>
          {winners && !cancelled && <Icon path={mdiTrophyOutline} size={0.8} />}
          {cancelled ? "Cancelled" : winners ? `${winners} won` : "Who played"}
          <Icon path={mdiChevronDown} size={0.7} className="chevron" />
        </summary>
        {!cancelled && !!event.finalScore?.length && (
          <ol className="scores">
            {event.finalScore.map(({ place, player, score }, i) => (
              <li key={i}>
                <span>
                  {place}. {nameOf(player) || "Unknown"}
                </span>
                <span>{score}</span>
              </li>
            ))}
          </ol>
        )}
        <p>Hosted by {nameOf(event.host) || "unknown"}</p>
        {players && (
          <p>
            {cancelled ? "Signed up" : "Played"}: {players}
          </p>
        )}
        <HowToPlay {...props} />
      </details>
    </article>
  );
}
