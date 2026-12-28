import { fireEvent, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it } from "vitest";
import { signInAs } from "../test/auth";
import { NOW } from "../test/fixtures";
import { renderWithProviders } from "../test/render";
import { API, server } from "../test/server";
import { LoggingContextProvider } from "./LoggingContext";
import Logs from "./Logs";

const DAY = 24 * 60 * 60;
const now = NOW.getTime() / 1000;
let queries: Record<string, string>[];

beforeEach(() => {
  signInAs("Avery", ["admin"]);
  queries = [];
  server.use(
    http.get(`${API}/api/activitylogs`, ({ request }) => {
      queries.push(Object.fromEntries(new URL(request.url).searchParams));
      return HttpResponse.json({ results: [] });
    })
  );
});

const openLogs = () =>
  renderWithProviders(
    <LoggingContextProvider>
      <Logs />
    </LoggingContextProvider>
  );

describe("Logs", () => {
  it("asks for the past day, in seconds", async () => {
    const { user } = openLogs();
    await user.click(await screen.findByRole("button", { name: "Run" }));
    await waitFor(() => expect(queries).toHaveLength(1));
    expect(queries).toEqual([{ startTime: String(now - DAY) }]);
  });

  it("asks for a chosen start and end", async () => {
    const { user, container } = openLogs();
    await screen.findByRole("button", { name: "Run" });
    const timeButton = Array.from(container.querySelectorAll("button")).find((b) => b.textContent !== "Run")!;
    await user.click(timeButton);
    await user.click(await screen.findByText("Absolute"));
    // Tests run in Denver time, so noon there is 18:00 UTC
    fireEvent.change(screen.getByLabelText("Start Time"), { target: { value: "2026-06-01T12:00" } });
    fireEvent.change(screen.getByLabelText("End Time"), { target: { value: "2026-06-02T12:00" } });
    await user.click(screen.getAllByRole("button", { name: "Run" }).at(-1)!);
    await waitFor(() => expect(queries.length).toBeGreaterThan(0));
    const start = Date.parse("2026-06-01T18:00:00Z") / 1000;
    expect(queries.at(-1)).toEqual({ startTime: String(start), endTime: String(start + DAY) });
  });
});
