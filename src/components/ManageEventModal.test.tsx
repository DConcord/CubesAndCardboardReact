import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { signInAs } from "../test/auth";
import { makeEvent, PAST, PLAYERS } from "../test/fixtures";
import { renderWithProviders } from "../test/render";
import { API, captureWrites, server, serveEvents } from "../test/server";
import { GameKnightEvent, ManagedEventTask, tbd_pics } from "../types/Events";
import ManageEventModal from "./EventManagement";

const { Avery, Blake, Casey } = PLAYERS;
const newId = expect.stringMatching(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);

function openForm(task: ManagedEventTask, event?: GameKnightEvent) {
  const close = vi.fn();
  return { close, ...renderWithProviders(<ManageEventModal close={close} task={task} gameKnightEvent={event} />) };
}
const submitButton = (name: string) => screen.getByRole("button", { name });

/** Opens the form, saves without edits, and returns the request. */
async function saveUnchanged(task: "Modify" | "Clone", event: GameKnightEvent) {
  const requests = captureWrites("event");
  const { user, close } = openForm(task, event);
  await user.click(submitButton(task === "Modify" ? "Update Event" : "Create Event"));
  await waitFor(() => expect(close).toHaveBeenCalled());
  expect(requests).toHaveLength(1);
  return requests[0];
}

beforeEach(() => signInAs("Avery", ["admin"]));

describe("Create", () => {
  it("stays disabled until a host and date are chosen, then sends the event", async () => {
    const requests = captureWrites("event");
    serveEvents([makeEvent({ game: "TBD", bgg_id: undefined, tbd_pic: tbd_pics[0] })]);
    const { user, close } = openForm("Create");
    expect(submitButton("Create Event")).toBeDisabled();

    await user.selectOptions(screen.getByRole("combobox", { name: "Choose Host" }), "Blake");
    expect(submitButton("Create Event")).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Select a date and time"), { target: { value: "2026-06-20T18:00" } });
    expect(submitButton("Create Event")).toBeEnabled();

    await user.click(submitButton("Create Event"));
    await waitFor(() => expect(close).toHaveBeenCalled());
    const { tbd_pic, ...body } = requests[0].body;
    expect(requests[0].method).toBe("POST");
    expect(body).toEqual({
      event_id: newId,
      event_type: "GameKnight",
      date: "2026-06-20T18:00",
      host: Blake,
      organizer: "",
      format: "Open",
      open_rsvp_eligibility: false,
      game: "TBD",
      attending: [Blake],
      not_attending: [],
      player_pool: [],
      organizer_pool: [Avery],
    });
    // A picture is picked that no other TBD event is using
    expect(tbd_pics).toContain(tbd_pic);
    expect(tbd_pic).not.toBe(tbd_pics[0]);
  });
});

describe("Modify", () => {
  it("updates the event with PUT and keeps its fields", async () => {
    const event = makeEvent({ pic_url: "https://example.com/pic.png" });
    const { method, body } = await saveUnchanged("Modify", event);
    expect(method).toBe("PUT");
    expect(body).toEqual(event);
  });

  it("sends refresh_image when it is ticked", async () => {
    const requests = captureWrites("event");
    const { user } = openForm("Modify", makeEvent());
    await user.click(screen.getByRole("checkbox", { name: "Refresh Image" }));
    await user.click(submitButton("Update Event"));
    await waitFor(() => expect(requests).toHaveLength(1));
    expect(requests[0].body.refresh_image).toBe(true);
  });

  it("removes game-only fields when the game is TBD", async () => {
    const event = makeEvent({
      game: "TBD",
      pic_url: "https://example.com/pic.png",
      refresh_image: true,
      tbd_pic: tbd_pics[3],
    });
    const { body } = await saveUnchanged("Modify", event);
    expect(body).not.toHaveProperty("bgg_id");
    expect(body).not.toHaveProperty("pic_url");
    expect(body).not.toHaveProperty("refresh_image");
    expect(body.tbd_pic).toBe(tbd_pics[3]);
  });

  it("clears the placeholder picture once a real game is chosen", async () => {
    const { body } = await saveUnchanged("Modify", makeEvent({ tbd_pic: tbd_pics[3] }));
    expect(body.tbd_pic).toBe("");
  });

  it("sends final score places as integers even if they were stored as strings", async () => {
    const finalScore = [
      { place: "1", player: Blake, score: "42" },
      { place: "2", player: Casey, score: "17" },
    ] as any;
    const { body } = await saveUnchanged("Modify", makeEvent({ date: PAST, attending: [Blake, Casey], finalScore }));
    expect(body.finalScore).toEqual([
      { place: 1, player: Blake, score: "42" },
      { place: 2, player: Casey, score: "17" },
    ]);
  });

  it("keeps the form open and reports a failed save", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    captureWrites("event", 400, "Invalid request body");
    const { user, close } = openForm("Modify", makeEvent());
    await user.click(submitButton("Update Event"));
    expect(await screen.findByText("Modify Event Failed")).toBeInTheDocument();
    expect(close).not.toHaveBeenCalled();
  });

  it.each<[string, Partial<GameKnightEvent>]>([
    ["the host is not in the host group", { host: Casey }],
    ["the game is blank", { game: "" }],
    ["a named game has no BGG ID", { bgg_id: undefined }],
    ["a reserved event has no spots", { format: "Reserved", total_spots: undefined }],
    ["a reserved event has one spot", { format: "Reserved", total_spots: 1 }],
  ])("cannot be saved when %s", (_reason, overrides) => {
    openForm("Modify", makeEvent(overrides as any));
    expect(submitButton("Update Event")).toBeDisabled();
  });
});

describe("Clone", () => {
  it("creates a new event with POST, with its own ID and without refresh_image", async () => {
    const { event_id, refresh_image, ...rest } = makeEvent({ refresh_image: true });
    const { method, body } = await saveUnchanged("Clone", { event_id, refresh_image, ...rest });
    expect(method).toBe("POST");
    expect(body).toEqual({ ...rest, event_id: newId });
    expect(body.event_id).not.toBe(event_id);
  });

  it("uses a different ID each time the form is opened", async () => {
    const first = await saveUnchanged("Clone", makeEvent());
    cleanup();
    const second = await saveUnchanged("Clone", makeEvent());
    expect(second.body.event_id).not.toBe(first.body.event_id);
  });
});

describe("When a new event's save fails", () => {
  beforeEach(() => void vi.spyOn(console, "error").mockImplementation(() => {}));

  it("reuses the same ID when saved again, so there is never a second event", async () => {
    const requests = captureWrites("event", 502, "Internal server error");
    const { user, close } = openForm("Clone", makeEvent());
    await user.click(submitButton("Create Event"));
    expect(await screen.findByText("Create Event Failed")).toBeInTheDocument();
    await waitFor(() => expect(submitButton("Create Event")).toBeEnabled());
    await user.click(submitButton("Create Event"));
    await waitFor(() => expect(requests).toHaveLength(2));
    expect(requests[1].body).toEqual(requests[0].body);
    expect(close).not.toHaveBeenCalled();
  });

  it("says so if the event was saved anyway", async () => {
    const requests = captureWrites("event", 502, "Internal server error");
    server.use(
      http.get(`${API}/api/events`, () => HttpResponse.json(requests.map(({ body }) => body))) // it was saved
    );
    const { user, close } = openForm("Clone", makeEvent());
    await user.click(submitButton("Create Event"));
    expect(await screen.findByText(/This event was already saved/)).toBeInTheDocument();
    expect(close).not.toHaveBeenCalled();
  });
});

describe("Delete", () => {
  it("needs DELETE typed first, then sends the ID", async () => {
    const requests = captureWrites("event");
    const event = makeEvent();
    const { user, close } = openForm("Delete", event);
    expect(submitButton("Delete")).toBeDisabled();
    await user.type(screen.getByRole("textbox"), "DELETE");
    await user.click(submitButton("Delete"));
    await waitFor(() => expect(close).toHaveBeenCalled());
    expect(requests).toEqual([{ method: "DELETE", query: { event_id: event.event_id }, body: undefined }]);
  });
});

describe("BGG search", () => {
  it("looks up the game and fills in its name and ID", async () => {
    const searches: string[] = [];
    server.use(
      http.get(`${API}/api/gamesearch`, ({ request }) => {
        searches.push(new URL(request.url).search);
        return HttpResponse.json([{ id: "13", name: "Catan", yearpublished: "1995", thumbnail: "" }]);
      })
    );
    const { user } = openForm("Modify", makeEvent({ game: "CATAN & more", bgg_id: undefined }));
    await user.click(submitButton("BGG"));
    await user.click(await screen.findByText("Catan (1995)"));
    expect(searches).toEqual(["?game=catan+%26+more"]);
    expect(screen.getByLabelText("Game")).toHaveValue("Catan");
    expect(screen.getByLabelText("BGG ID")).toHaveValue(13);
  });
});

describe("Final scores", () => {
  const save = () => submitButton("Save Scores");

  it("can be saved only when complete, and are then sent", async () => {
    const requests = captureWrites("event");
    const { user } = openForm("Modify", makeEvent({ date: PAST, attending: [Blake, Casey] }));
    const scores = screen.getAllByPlaceholderText("Score");
    await user.type(scores[0], "42");
    expect(save()).toBeDisabled();
    await user.type(scores[1], "17");
    expect(save()).toBeEnabled();

    // The same player twice is invalid
    const secondPlayer = screen.getAllByRole("combobox", { name: "Choose Player" })[1];
    await user.selectOptions(secondPlayer, "Blake");
    expect(save()).toBeDisabled();
    await user.selectOptions(secondPlayer, "Casey");

    await user.click(save());
    await user.click(submitButton("Update Event"));
    await waitFor(() => expect(requests).toHaveLength(1));
    expect(requests[0].body.finalScore).toEqual([
      { place: 1, player: Blake, score: "42" },
      { place: 2, player: Casey, score: "17" },
    ]);
  });
});
