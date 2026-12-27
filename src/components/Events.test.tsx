import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { signInAs } from "../test/auth";
import { makeEvent, PAST, PLAYERS } from "../test/fixtures";
import { renderWithProviders } from "../test/render";
import { serveEvents } from "../test/server";
import UpcomingEvents from "./Events";

const { Blake, Casey, Drew } = PLAYERS;
const card = (game: string) => within(screen.getByText(game).closest(".card") as HTMLElement);

describe("private events", () => {
  const events = [
    makeEvent({ event_id: "open", game: "Open Game" }),
    makeEvent({ event_id: "private", game: "Secret Game", format: "Private", total_spots: 4, player_pool: [Blake, Casey] }),
  ];

  it.each([
    ["signed-out visitors", () => {}, false],
    ["players who are not invited", () => signInAs("Drew"), false],
    ["invited players", () => signInAs("Casey"), true],
    ["admins", () => signInAs("Avery", ["admin"]), true],
  ])("for %s", async (_who, signIn, visible) => {
    signIn();
    serveEvents(events);
    renderWithProviders(<UpcomingEvents />);
    await screen.findByText("Open Game");
    expect(!!screen.queryByText("Secret Game")).toBe(visible);
  });
});

describe("admin controls", () => {
  it("are shown to admins", async () => {
    signInAs("Avery", ["admin"]);
    serveEvents([makeEvent()]);
    renderWithProviders(<UpcomingEvents />);
    await screen.findByText("Test Game");
    for (const name of ["Create Event", "Modify", "Delete", "Clone"])
      expect(screen.getByRole("button", { name })).toBeInTheDocument();
  });

  it("are hidden from players", async () => {
    signInAs("Casey");
    serveEvents([makeEvent()]);
    renderWithProviders(<UpcomingEvents />);
    await screen.findByText("Test Game");
    for (const name of ["Create Event", "Modify", "Delete", "Clone"])
      expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
  });

  it("let a host modify only their own event", async () => {
    signInAs("Blake", ["player", "host"]);
    serveEvents([
      makeEvent({ event_id: "mine", game: "My Game" }),
      makeEvent({ event_id: "other", game: "Other Game", host: PLAYERS.Avery }),
    ]);
    renderWithProviders(<UpcomingEvents />);
    await screen.findByText("My Game");
    expect(card("My Game").getByRole("button", { name: "Modify" })).toBeInTheDocument();
    expect(card("My Game").queryByRole("button", { name: "Delete" })).not.toBeInTheDocument();
    expect(card("Other Game").queryByRole("button", { name: "Modify" })).not.toBeInTheDocument();
  });
});

describe("RSVP controls", () => {
  it("appear only on events the player can answer", async () => {
    signInAs("Casey");
    const full = { format: "Reserved", total_spots: 2 } as const;
    serveEvents([
      makeEvent({ event_id: "1", game: "Available" }),
      makeEvent({ event_id: "2", game: "Hosting", host: Casey, attending: [Casey] }),
      makeEvent({ event_id: "3", game: "Full", ...full, attending: [Blake, Drew] }),
      makeEvent({ event_id: "4", game: "Full But Going", ...full, attending: [Blake, Casey] }),
      makeEvent({ event_id: "5", game: "Finished", date: PAST }),
    ]);
    renderWithProviders(<UpcomingEvents />);
    await waitFor(() => expect(screen.getAllByText(/Can you make it/)).toHaveLength(2));
    expect(card("Available").getByText(/Can you make it/)).toBeInTheDocument();
    expect(card("Full But Going").getByText(/Can you make it/)).toBeInTheDocument();
  });

  it("are hidden from signed-out visitors", async () => {
    serveEvents([makeEvent()]);
    renderWithProviders(<UpcomingEvents />);
    await screen.findByText("Test Game");
    expect(screen.queryByText(/Can you make it/)).not.toBeInTheDocument();
  });
});
