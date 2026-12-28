import { screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { signInAs } from "../test/auth";
import { renderWithProviders } from "../test/render";
import { API, captureWrites, server } from "../test/server";
import { GameTutorial } from "../types/GameTutorials";
import GameTutorials from "./GameTutorials";

const catan: GameTutorial = { bgg_id: 13, game: "Catan", type: "url", content: "https://example.com/catan" };
const button = (name: string) => screen.getByRole("button", { name });

async function openPage() {
  const view = renderWithProviders(<GameTutorials />);
  const row = (await screen.findByText("Catan")).closest("tr")!;
  const [edit, remove] = within(row).getAllByRole("button");
  return { ...view, edit, remove };
}

beforeEach(() => {
  signInAs("Avery", ["admin"]);
  server.use(http.get(`${API}/game_tutorials.json`, () => HttpResponse.json({ 13: catan })));
});

describe("Game tutorials", () => {
  it("adds one, but not twice for the same game", async () => {
    const added: GameTutorial = { bgg_id: 822, game: "Carcassonne", type: "youtube", content: "abc123" };
    const requests = captureWrites("gametutorial", 201, { 13: catan, 822: added });
    const { user } = await openPage();
    await user.click(button("New Game Tutorial"));
    await user.type(await screen.findByLabelText("Game"), added.game);
    const id = screen.getByLabelText("BGG ID");
    await user.clear(id);
    await user.type(id, "13");
    expect(screen.getByText(/Tutorial already exists/)).toBeInTheDocument();
    expect(button("Create Tutorial")).toBeDisabled();
    await user.clear(id);
    await user.type(id, "822");
    await user.type(screen.getByLabelText("Value"), added.content);
    await user.selectOptions(screen.getByRole("combobox"), "youtube");
    await user.click(button("Create Tutorial"));
    await waitFor(() => expect(requests).toHaveLength(1));
    expect(requests[0]).toEqual({ method: "PUT", query: {}, body: added });
    expect(await screen.findByText("Carcassonne")).toBeInTheDocument();
  });

  it("edits one", async () => {
    const requests = captureWrites("gametutorial", 201, { 13: catan });
    const { user, edit } = await openPage();
    await user.click(edit);
    await user.type(await screen.findByLabelText("Value"), "/v2");
    await user.click(button("Update Tutorial"));
    await waitFor(() => expect(requests).toHaveLength(1));
    expect(requests[0].body).toEqual({ ...catan, content: "https://example.com/catan/v2" });
  });

  it("deletes one after DELETE is typed", async () => {
    const requests = captureWrites("gametutorial", 200, {});
    const { user, remove } = await openPage();
    await user.click(remove);
    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByRole("button", { name: "Delete" })).toBeDisabled();
    await user.type(dialog.getByRole("textbox"), "DELETE");
    await user.click(dialog.getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(requests).toHaveLength(1));
    expect(requests[0]).toEqual({ method: "DELETE", query: { bgg_id: "13" }, body: undefined });
    await waitFor(() => expect(screen.queryByText("Catan")).not.toBeInTheDocument());
  });

  it("stays open when saving fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    captureWrites("gametutorial", 502, "Internal server error");
    const { user, edit } = await openPage();
    await user.click(edit);
    await user.click(await screen.findByRole("button", { name: "Update Tutorial" }));
    expect(await screen.findByText("Modify Tutorial entry failed")).toBeInTheDocument();
  });
});
