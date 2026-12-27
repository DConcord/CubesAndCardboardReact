import { screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { signInAs } from "../test/auth";
import { makeEvent, PLAYERS } from "../test/fixtures";
import { renderWithProviders } from "../test/render";
import { API, captureWrites, server } from "../test/server";
import { RsvpFooter } from "./EventManagement";

const { Blake, Casey, Drew } = PLAYERS;
const button = (name: "Yes" | "No") => screen.getByRole("button", { name });

describe("RsvpFooter", () => {
  beforeEach(() => signInAs("Casey"));

  it.each([
    ["Yes", "attending"],
    ["No", "not_attending"],
  ] as const)("%s adds an RSVP with POST and a body", async (name, rsvp) => {
    const event = makeEvent();
    const requests = captureWrites("event/rsvp");
    const { user } = renderWithProviders(<RsvpFooter event={event} index={0} />);
    await user.click(button(name));
    await waitFor(() => expect(requests).toHaveLength(1));
    expect(requests[0]).toEqual({
      method: "POST",
      query: {},
      body: { event_id: event.event_id, user_id: Casey, rsvp },
    });
  });

  it.each([
    ["Yes", "attending", { attending: [Blake, Casey] }],
    ["No", "not_attending", { not_attending: [Casey] }],
  ] as const)("%s again removes the RSVP with DELETE and query params", async (name, rsvp, current) => {
    const event = makeEvent(current as any);
    const requests = captureWrites("event/rsvp");
    const { user } = renderWithProviders(<RsvpFooter event={event} index={0} />);
    await user.click(button(name));
    await waitFor(() => expect(requests).toHaveLength(1));
    expect(requests[0]).toMatchObject({
      method: "DELETE",
      query: { event_id: event.event_id, user_id: Casey, rsvp },
    });
  });

  it("locks both buttons until the save finishes", async () => {
    let finish = () => {};
    const saving = new Promise<void>((resolve) => (finish = resolve));
    server.use(
      http.post(`${API}/api/event/rsvp`, async () => {
        await saving;
        return HttpResponse.json({});
      })
    );
    const { user } = renderWithProviders(<RsvpFooter event={makeEvent()} index={0} />);
    await user.click(button("Yes"));
    screen.getAllByRole("button").forEach((b) => expect(b).toBeDisabled());
    finish();
    await waitFor(() => expect(button("Yes")).toBeEnabled());
    expect(button("No")).toBeEnabled();
  });

  it("shows the API's reason when the save fails and unlocks the buttons", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    captureWrites("event/rsvp", 409, "Event is full");
    const { user } = renderWithProviders(<RsvpFooter event={makeEvent()} index={0} />);
    await user.click(button("Yes"));
    expect(await screen.findByText(/Event is full/)).toBeInTheDocument();
    expect(button("Yes")).toBeEnabled();
  });

  it("shows a message instead of buttons to players outside the pool", () => {
    renderWithProviders(<RsvpFooter event={makeEvent({ format: "Reserved", player_pool: [Drew] })} index={0} />);
    expect(screen.getByText(/remaining slots will open/)).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
