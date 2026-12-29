import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router";
import { render } from "@testing-library/react";
import { signInAs } from "../test/auth";
import { makeEvent, PAST, PLAYERS } from "../test/fixtures";
import { renderWithProviders } from "../test/render";
import { captureWrites, serveEvents } from "../test/server";
import { getLook, setLook } from "../utilities/look";
import LookToggle from "../components/LookToggle";
import { isHolidaySeason } from "./dates";
import { reviewYear } from "./review";
import TableEvents from "./TableEvents";

const { Avery, Blake, Casey, Drew } = PLAYERS;
const card = (game: string) => within(screen.getByText(game).closest("article") as HTMLElement);
const secret = (overrides = {}) =>
  makeEvent({ event_id: "p", game: "Secret Game", format: "Private", total_spots: 4, player_pool: [Blake, Casey], ...overrides });
const openPast = async (user: ReturnType<typeof renderWithProviders>["user"]) =>
  user.click(await screen.findByRole("link", { name: "Past games" }));

afterEach(() => vi.unstubAllEnvs());

describe("look toggle", () => {
  it("starts in the new look, then switches and remembers the choice", async () => {
    vi.stubEnv("VITE_LOOK_TOGGLE", "true");
    expect(localStorage.getItem("look")).toBeNull();
    expect(getLook()).toBe("table");
    const { user } = renderWithProviders(<LookToggle />);
    await user.click(screen.getByRole("button", { name: "Switch to old look" }));
    expect(localStorage.getItem("look")).toBe("classic");
    expect(getLook()).toBe("classic");
    expect(document.documentElement.dataset.look).toBeUndefined();
    await user.click(screen.getByRole("button", { name: "Switch to new look" }));
    expect(getLook()).toBe("table");
    expect(document.documentElement.dataset.look).toBe("table");
  });

  it("steps through the palettes in the new look only, and remembers the choice", async () => {
    vi.stubEnv("VITE_LOOK_TOGGLE", "true");
    setLook("classic");
    const { user } = renderWithProviders(<LookToggle />);
    expect(screen.queryByRole("button", { name: /Colors/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Switch to new look" }));
    for (const [shown, next] of [["green", "midnight"], ["midnight", "plum"], ["plum", "charcoal"], ["charcoal", "green"]]) {
      await user.click(screen.getByRole("button", { name: `Colors: ${shown}` }));
      expect(document.documentElement.dataset.palette).toBe(next);
      expect(localStorage.getItem("palette")).toBe(next);
    }
  });

  it("previews both pages for having no events, then goes back to the real ones", async () => {
    vi.stubEnv("VITE_LOOK_TOGGLE", "true");
    setLook("table");
    serveEvents([makeEvent({ game: "Real Game" })]);
    const { user } = renderWithProviders(<><TableEvents /><LookToggle /></>);
    await screen.findByText("Real Game");
    await user.click(screen.getByRole("button", { name: "Events: real" }));
    expect(screen.getByRole("heading", { name: "The table is resting for the holidays" })).toBeVisible();
    expect(screen.queryByText("Real Game")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Events: holiday" }));
    expect(screen.getByRole("heading", { name: "The next game is still in the box" })).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Events: everyday" }));
    expect(screen.getByText("Real Game")).toBeVisible();
  });

  it("opens from one button on phones, stays open while used, and closes on a tap elsewhere", async () => {
    vi.stubEnv("VITE_LOOK_TOGGLE", "true");
    const { user } = renderWithProviders(<><p>Page</p><LookToggle /></>);
    const options = screen.getByRole("button", { name: "Preview options" });
    expect(options).toHaveAttribute("aria-expanded", "false");
    await user.click(options);
    await user.click(screen.getByRole("button", { name: /Colors/ }));
    expect(options).toHaveAttribute("aria-expanded", "true");
    await user.click(screen.getByText("Page"));
    expect(options).toHaveAttribute("aria-expanded", "false");
  });

  it("is unavailable, and ignores a saved choice, where it is not turned on", () => {
    vi.stubEnv("VITE_LOOK_TOGGLE", "");
    setLook("table");
    expect(getLook()).toBe("classic");
    const { container } = render(<LookToggle />, { wrapper: MemoryRouter });
    expect(container).toBeEmptyDOMElement();
  });
});

describe("events only some people can see", () => {
  it.each([
    ["signed-out visitors", () => {}, false],
    ["players who are not invited", () => signInAs("Drew"), false],
    ["invited players", () => signInAs("Casey"), true],
    ["admins", () => signInAs("Avery", ["admin"]), true],
  ])("for %s", async (_who, signIn, visible) => {
    signIn();
    serveEvents([secret()]);
    const { container } = renderWithProviders(<TableEvents />);
    if (visible) await screen.findByText("Secret Game");
    else await screen.findByRole("heading", { name: "The next game is still in the box" });
    expect(!!screen.queryByText("Secret Game")).toBe(visible);
    expect(container.textContent).not.toMatch(/private/i);
  });

  it("stay out of past games, the year review and Last on the table", async () => {
    signInAs("Drew");
    serveEvents([
      secret({ date: PAST, finalScore: [{ place: 1, player: Casey, score: "9" }] }),
      makeEvent({ event_id: "o", game: "Shared Game", date: PAST }),
    ]);
    const { user } = renderWithProviders(<TableEvents />);
    await screen.findByRole("heading", { name: "Last on the table" });
    expect(await screen.findByText("Shared Game")).toBeInTheDocument();
    expect(screen.queryByText("Secret Game")).not.toBeInTheDocument();
    await openPast(user);
    expect(await screen.findByText("1 night")).toBeInTheDocument();
    expect(screen.queryByText("Secret Game")).not.toBeInTheDocument();
    expect(screen.queryByText(/most wins/)).not.toBeInTheDocument();
  });
});

describe("when there is nothing to show", () => {
  it("hides past games from signed-out visitors", async () => {
    serveEvents([makeEvent({ date: PAST })]);
    renderWithProviders(<TableEvents />);
    await screen.findByRole("heading", { name: "The next game is still in the box" });
    expect(screen.queryByText("Last on the table")).not.toBeInTheDocument();
    expect(screen.queryByText("Past games")).not.toBeInTheDocument();
  });

  it.each([
    ["2026-10-31T23:00:00-06:00", false],
    ["2026-11-01T01:00:00-06:00", true],
    ["2027-01-31T23:00:00-07:00", true],
    ["2027-02-01T01:00:00-07:00", false],
  ])("holiday message at %s: %s", (now, holiday) => expect(isHolidaySeason(new Date(now))).toBe(holiday));
});

describe("event controls", () => {
  it("gives admins Create, Modify, Clone and Delete", async () => {
    signInAs("Avery", ["admin"]);
    serveEvents([makeEvent()]);
    const { user } = renderWithProviders(<TableEvents />);
    await user.click(await screen.findByRole("button", { name: "Manage Test Game" }));
    for (const name of ["Create event", "Modify", "Clone", "Delete"])
      expect(screen.getByRole("button", { name })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Hide admin tools" }));
    expect(screen.queryByRole("button", { name: "Manage Test Game" })).not.toBeInTheDocument();
  });

  it("lets a host modify only their own event", async () => {
    signInAs("Blake", ["player", "host"]);
    serveEvents([
      makeEvent({ event_id: "mine", game: "My Game" }),
      makeEvent({ event_id: "other", game: "Other Game", host: Avery }),
    ]);
    const { user } = renderWithProviders(<TableEvents />);
    await user.click(await screen.findByRole("button", { name: "Manage My Game" }));
    expect(screen.getByRole("button", { name: "Modify" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Delete" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Manage Other Game" })).not.toBeInTheDocument();
  });
});

describe("answering", () => {
  it("offers buttons only where the player can answer", async () => {
    signInAs("Casey");
    const full = { format: "Reserved", total_spots: 2 } as const;
    serveEvents([
      makeEvent({ event_id: "1", game: "Available" }),
      makeEvent({ event_id: "2", game: "Hosting", host: Casey, attending: [Casey] }),
      makeEvent({ event_id: "3", game: "Packed", ...full, attending: [Blake, Drew] }),
      makeEvent({ event_id: "4", game: "Going", ...full, attending: [Blake, Casey] }),
      makeEvent({ event_id: "5", game: "Called Off", status: "Cancelled" }),
      makeEvent({ event_id: "6", game: "Later Pool", format: "Reserved", total_spots: 4, player_pool: [Drew] }),
    ]);
    renderWithProviders(<TableEvents />);
    await screen.findByText("Available");
    expect(screen.getAllByRole("button", { name: "I'm in" })).toHaveLength(1);
    expect(card("Available").getByRole("button", { name: "I'm in" })).toBeInTheDocument();
    expect(card("Hosting").getByText("You're hosting")).toBeInTheDocument();
    expect(card("Packed").getByText("Full")).toBeInTheDocument();
    expect(card("Going").getByText("You're in")).toBeInTheDocument();
    expect(card("Called Off").getByText("Cancelled")).toBeInTheDocument();
    expect(card("Later Pool").getByText(/midnight the Sunday before/)).toBeInTheDocument();
  });

  it("saves, changes and clears an answer", async () => {
    signInAs("Casey");
    const requests = captureWrites("event/rsvp");
    serveEvents([makeEvent()]);
    const { user } = renderWithProviders(<TableEvents />);
    const answered = (event: object) => serveEvents([makeEvent(event)]);
    const yes = await screen.findByRole("button", { name: "I'm in" });
    answered({ attending: [Blake, Casey] });
    await user.click(yes);
    await screen.findByText("You're in");
    expect(requests[0]).toMatchObject({ method: "POST", body: { user_id: Casey, rsvp: "attending" } });

    answered({ not_attending: [Casey] });
    await user.click(screen.getByRole("button", { name: "Change" }));
    await user.click(screen.getByRole("button", { name: "Can't make it" }));
    await screen.findByText("You can't make it");
    expect(requests[1]).toMatchObject({ method: "POST", body: { rsvp: "not_attending" } });

    answered({});
    await user.click(screen.getByRole("button", { name: "Change" }));
    await user.click(screen.getByRole("button", { name: "Clear my answer" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "I'm in" })).toBeEnabled());
    expect(requests[2]).toMatchObject({ method: "DELETE", query: { rsvp: "not_attending" } });
  });
});

it("reviews a year without cancelled games or TBD titles", () => {
  const names: Record<string, string> = { [Blake]: "Blake", [Casey]: "Casey" };
  const won = (player: string) => [{ place: 1, player, score: "1" }];
  const review = reviewYear(
    [
      makeEvent({ game: "Chess", attending: [Blake, Casey], finalScore: won(Casey) }),
      makeEvent({ game: "Chess", attending: [Casey], finalScore: won(Casey) }),
      makeEvent({ game: "TBD", attending: [Blake], finalScore: won(Blake) }),
      makeEvent({ game: "Go", attending: [Blake], status: "Cancelled" }),
    ],
    (id) => names[id]
  );
  expect(review).toEqual({
    nights: 3,
    game: { names: "Chess", count: 2 },
    wins: { names: "Casey", count: 2 },
    attendance: { names: "Blake and Casey", count: 2 },
  });
});
