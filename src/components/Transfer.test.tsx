import { screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, expect, it, vi } from "vitest";
import { signInAs } from "../test/auth";
import { makeEvent, PLAYERS, playersGroups } from "../test/fixtures";
import { renderWithProviders } from "../test/render";
import { API, captureWrites, server } from "../test/server";
import TransferProdEvents from "./TransferProdEvents";
import TransferProdPlayers from "./TransferProdPlayers";

// These tools copy prod's events and players into sandbox
beforeEach(() => signInAs("Avery", ["admin"]));

it("imports the selected players by ID", async () => {
  const pools: (string | null)[] = [];
  server.use(
    http.get(`${API}/api/players`, ({ request }) => {
      pools.push(new URL(request.url).searchParams.get("user_pool"));
      return HttpResponse.json(playersGroups);
    })
  );
  const requests = captureWrites("players/import", 200, playersGroups);
  const close = vi.fn();
  const { user } = renderWithProviders(<TransferProdPlayers close={close} />);
  const boxes = await screen.findAllByRole("checkbox");
  boxes.forEach((box) => expect(box).toBeChecked());
  await user.click(boxes[0]);
  await user.click(screen.getByRole("button", { name: "Transfer" }));
  await waitFor(() => expect(close).toHaveBeenCalled());
  expect(pools).toContain("prod");
  const { Blake, Casey, Drew } = PLAYERS;
  expect(requests).toEqual([{ method: "POST", query: {}, body: [Blake, Casey, Drew] }]);
});

it("creates missing events and updates existing ones", async () => {
  const existing = makeEvent();
  const missing = makeEvent({ event_id: "10000000-0000-4000-8000-000000000002", game: "Another Game" });
  server.use(
    http.get(`${API}/api/events`, ({ request }) => {
      const prod = new URL(request.url).searchParams.get("tableType") === "prod";
      return HttpResponse.json(prod ? [existing, missing] : [existing]);
    })
  );
  const requests = captureWrites("event", 201);
  const close = vi.fn();
  const { user } = renderWithProviders(<TransferProdEvents close={close} />);
  await screen.findByText("Another Game");
  for (const box of screen.getAllByRole("checkbox").slice(1)) await user.click(box); // the first is an option
  await user.click(screen.getByRole("button", { name: "Transfer" }));
  await waitFor(() => expect(close).toHaveBeenCalled());
  expect(requests).toHaveLength(2);
  expect(requests).toContainEqual({ method: "PUT", query: {}, body: existing });
  expect(requests).toContainEqual({ method: "POST", query: {}, body: missing });
});
