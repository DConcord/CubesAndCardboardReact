import { ReactNode, useState } from "react";
import Dropdown from "react-bootstrap/Dropdown";
import { mdiDotsHorizontal } from "@mdi/js";
import Icon from "../components/Icon";
import { ManagedEventTask, GameKnightEvent } from "../types/Events";
import { GameTutorials } from "../types/GameTutorials";
import { dayOfMonth, monthName, weekday } from "./dates";
import { trimArt, trimmedArt } from "./trimBars";
import { Viewer } from "../utilities/eventRules";

export type Manage = (task: ManagedEventTask, event?: GameKnightEvent) => void;

export const gameTitle = ({ game }: GameKnightEvent) => (game === "TBD" ? "Game to be decided" : game);

export function Meeple({ className = "" }: { className?: string }) {
  return (
    <svg className={`meeple ${className}`} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 2.5c2 0 3.4 1.5 3.4 3.4 0 .9-.3 1.6-.8 2.2 3.2.9 7.4 2.6 7.4 4.6 0 1.6-2.6 1.8-5 1.7.9 2 3 4.6 3 6.1 0 .8-.5 1-1.3 1h-4.4c-.8 0-1-.5-1.3-1.2l-1-2.3-1 2.3c-.3.7-.5 1.2-1.3 1.2H5.3c-.8 0-1.3-.2-1.3-1 0-1.5 2.1-4.1 3-6.1-2.4.1-5-.1-5-1.7 0-2 4.2-3.7 7.4-4.6-.5-.6-.8-1.3-.8-2.2 0-1.9 1.4-3.4 3.4-3.4z" />
    </svg>
  );
}

/** Box art at any shape, with a blurred copy filling the space around it. */
export function GameArt({ event, children }: { event: GameKnightEvent; children?: ReactNode }) {
  // Game art sits beside the site, and trimming needs the same address (vite.config.ts passes it on locally)
  const isGameArt = !!event.bgg_id && event.bgg_id > 0;
  const original = isGameArt ? `/${event.bgg_id}.png` : `/${event.tbd_pic || "coming_soon.png"}`;
  const [broken, setBroken] = useState("");
  const [, setTrimmed] = useState("");
  const ready = !isGameArt || broken === original ? undefined : trimmedArt(original);
  const src = broken === original ? "/coming_soon.png" : ready ?? original;
  const checking = isGameArt && broken !== original && !ready; // hidden, so the bars never flash up
  return (
    <div className={`game-art ${event.status === "Cancelled" ? "is-cancelled" : ""} ${checking ? "is-checking" : ""}`}>
      <img className="game-art-glow" src={src} alt="" loading="lazy" />
      <img
        className="game-art-box"
        src={src}
        alt={`${gameTitle(event)} art`}
        loading="lazy"
        onLoad={(e) => {
          if (checking) trimArt(e.currentTarget, original).then(setTrimmed);
        }}
        onError={() => setBroken(original)}
      />
      {children}
      {event.status === "Cancelled" && (
        <div className="stamp" aria-hidden="true">
          [Cancelled]
        </div>
      )}
    </div>
  );
}

export function DateBadge({ date }: { date: string }) {
  return (
    <div className="date-badge">
      <div>{weekday(date)}</div>
      <strong>{dayOfMonth(date)}</strong>
      <div>{monthName(date)}</div>
    </div>
  );
}

/** Game name, linked to BoardGameGeek when it is a known game. */
export function GameName({ event }: { event: GameKnightEvent }) {
  if (!event.bgg_id || event.bgg_id <= 0 || event.game === "TBD") return <>{gameTitle(event)}</>;
  return (
    <a
      className="game-link"
      href={`https://boardgamegeek.com/boardgameexpansion/${event.bgg_id}`}
      target="_blank"
      rel="noopener noreferrer"
    >
      {event.game}
    </a>
  );
}

interface HowToPlayProps {
  event: GameKnightEvent;
  tutorials: GameTutorials;
  playVideo: (videoCode: string) => void;
}
export function HowToPlay({ event, tutorials, playVideo }: HowToPlayProps) {
  const tutorial = event.bgg_id && event.game !== "TBD" ? tutorials[event.bgg_id] : undefined;
  if (!tutorial) return null;
  return tutorial.type == "url" ? (
    <a className="how-to" href={tutorial.content} target="_blank" rel="noopener noreferrer">
      How to play
    </a>
  ) : (
    <button type="button" className="how-to" onClick={() => playVideo(tutorial.content)}>
      How to play
    </button>
  );
}

interface ManageMenuProps {
  event: GameKnightEvent;
  viewer: Viewer;
  showAdmin: boolean;
  manage: Manage;
}
/** Admins get every action. A host can modify their own event. */
export function ManageMenu({ event, viewer, showAdmin, manage }: ManageMenuProps) {
  const asAdmin = viewer.isAdmin && showAdmin;
  const asHost = !viewer.isAdmin && viewer.signedIn && viewer.userId === event.host;
  if (!asAdmin && !asHost) return null;
  return (
    <Dropdown align="end" className="manage-menu">
      <Dropdown.Toggle bsPrefix="manage-toggle" aria-label={`Manage ${gameTitle(event)}`}>
        <Icon path={mdiDotsHorizontal} size={1} />
      </Dropdown.Toggle>
      <Dropdown.Menu>
        <Dropdown.Item as="button" onClick={() => manage("Modify", event)}>
          Modify
        </Dropdown.Item>
        {asAdmin && (
          <>
            <Dropdown.Item as="button" onClick={() => manage("Clone", event)}>
              Clone
            </Dropdown.Item>
            <Dropdown.Divider />
            <Dropdown.Item as="button" className="text-danger" onClick={() => manage("Delete", event)}>
              Delete
            </Dropdown.Item>
          </>
        )}
      </Dropdown.Menu>
    </Dropdown>
  );
}
