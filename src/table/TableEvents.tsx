import { lazy, Suspense, useState } from "react";
import Modal from "react-bootstrap/Modal";
import { usePasswordless } from "amazon-cognito-passwordless-auth/react";
import { useQuery } from "@tanstack/react-query";
import { Link, useOutletContext, useSearchParams } from "react-router";
import { fetchGameTutorialsOptions, fetchPlayersOptions } from "../components/Queries";
import { useShowAdmin, useUpcomingEvents } from "../components/useUpcomingEvents";
import { GameKnightEvent, ManagedEventTask } from "../types/Events";
import Authenticated from "../utilities/Authenticated";
import { canSeeEvent, playerNamer } from "../utilities/eventRules";
import { useEventsView } from "../utilities/look";
import { hasStarted, isTodayOrLater } from "./dates";
import { LastOnTheTable, NoEvents } from "./NoEvents";
import PastGames from "./PastGames";
import UpcomingCard from "./UpcomingCard";
import useViewer from "./useViewer";

const TShoot = lazy(() => import("../components/TShoot"));
const ManageEventModal = lazy(() => import("../components/EventManagement"));
const TransferProdEventsModal = lazy(() => import("../components/TransferProdEvents"));

const canTransfer =
  ["test", "sandbox"].includes(import.meta.env.MODE) && import.meta.env.VITE_API_URL !== "events.cubesandcardboard.net";

/** What NavigationBar hands to the page inside it */
export type LayoutContext = { signIn: () => void } | undefined;

export default function TableEvents() {
  const { signInStatus } = usePasswordless();
  const viewer = useViewer();
  const signIn = useOutletContext<LayoutContext>()?.signIn;
  const [showAdmin, setShowAdmin] = useShowAdmin();
  const eventsQuery = useUpcomingEvents();
  const playersQuery = useQuery(fetchPlayersOptions());
  const tutorialsQuery = useQuery(fetchGameTutorialsOptions());
  const eventsView = useEventsView();
  const [searchParams] = useSearchParams();
  const showPast = viewer.signedIn && searchParams.get("view") === "past";

  const [managed, setManaged] = useState<{ task: ManagedEventTask; event: GameKnightEvent | null }>();
  const [showTransfer, setShowTransfer] = useState(false);
  const [video, setVideo] = useState("");
  // An open form stays open while the sign-in is renewed
  const checkingSignIn =
    signInStatus === "CHECKING" || (["REFRESHING_SIGN_IN", "SIGNING_IN"].includes(signInStatus) && !managed);

  if (playersQuery.isError || eventsQuery.isError || tutorialsQuery.isError)
    return (
      <main className="table-page" role="alert">
        The events didn't load. Refresh the page to try again.
      </main>
    );
  if (!playersQuery.isSuccess || !eventsQuery.isSuccess || !tutorialsQuery.isSuccess || checkingSignIn)
    return (
      <main className="table-page" role="status">
        Setting up the table...
      </main>
    );

  const upcoming = eventsQuery.data
    .filter((event) => isTodayOrLater(event.date) && canSeeEvent(event, viewer))
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  const next = upcoming.find((event) => !hasStarted(event.date) && event.status !== "Cancelled");
  const nothingToShow = !showPast && (!upcoming.length || eventsView !== "real");

  const shared = {
    nameOf: playerNamer(playersQuery.data),
    tutorials: tutorialsQuery.data,
    playVideo: setVideo,
    showAdmin,
    manage: (task: ManagedEventTask, event?: GameKnightEvent) => setManaged({ task, event: event ?? null }),
  };
  const tab = (name: string, to: string, current: boolean) => (
    <Link to={to} className="tab" aria-current={current ? "page" : undefined}>
      {name}
    </Link>
  );

  return (
    <main className="table-main">
      {viewer.signedIn && (
        <div className="table-page table-bar">
          <nav aria-label="Events" className="tabs">
            {tab("Upcoming", "/", !showPast)}
            {tab("Past games", "/?view=past", showPast)}
          </nav>
          {viewer.isAdmin && (
            <div className="admin-bar">
              {showAdmin && (
                <button type="button" className="btn btn-primary" onClick={() => shared.manage("Create")}>
                  Create event
                </button>
              )}
              {showAdmin && canTransfer && (
                <button type="button" className="btn btn-outline-secondary" onClick={() => setShowTransfer(true)}>
                  Transfer
                </button>
              )}
              <button type="button" className="btn btn-outline-secondary" onClick={() => setShowAdmin(!showAdmin)}>
                {showAdmin ? "Hide admin tools" : "Show admin tools"}
              </button>
            </div>
          )}
        </div>
      )}

      {nothingToShow && (
        <NoEvents
          signedIn={viewer.signedIn}
          signIn={signIn}
          holiday={eventsView === "real" ? undefined : eventsView === "holiday"}
        />
      )}
      {!(nothingToShow && !viewer.signedIn) && (
        <div className="table-page table-content">
          {showPast ? (
            <PastGames {...shared} />
          ) : nothingToShow ? (
            <LastOnTheTable />
          ) : (
            <>
              {next && <UpcomingCard featured key={next.event_id} event={next} signIn={signIn} {...shared} />}
              <div className="event-grid">
                {upcoming
                  .filter((event) => event !== next)
                  .map((event) => (
                    <UpcomingCard key={event.event_id} event={event} {...shared} />
                  ))}
              </div>
            </>
          )}
          <Authenticated given_name={["Colten", "Joe"]}>
            <Suspense fallback={<>...</>}>
              <TShoot />
            </Suspense>
          </Authenticated>
        </div>
      )}

      <Modal show={!!managed} onHide={() => setManaged(undefined)} backdrop="static" keyboard={false}>
        <Suspense fallback={<>...</>}>
          {managed && (
            <ManageEventModal close={() => setManaged(undefined)} task={managed.task} gameKnightEvent={managed.event} />
          )}
        </Suspense>
      </Modal>
      {canTransfer && (
        <Modal show={showTransfer} onHide={() => setShowTransfer(false)} backdrop="static" keyboard={false}>
          <Suspense fallback={<>...</>}>
            <TransferProdEventsModal close={() => setShowTransfer(false)} />
          </Suspense>
        </Modal>
      )}
      <Modal show={!!video} onHide={() => setVideo("")}>
        <Modal.Header closeButton>
          <Modal.Title>How to play</Modal.Title>
        </Modal.Header>
        <div className="ratio ratio-16x9">
          {video && (
            <iframe
              src={`https://www.youtube.com/embed/${video}`}
              title="How to play video"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
            />
          )}
        </div>
      </Modal>
    </main>
  );
}
