import { screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { ComponentProps } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { authState, signInAs } from "../test/auth";
import { PLAYERS, playersGroups } from "../test/fixtures";
import { renderWithProviders } from "../test/render";
import { API, captureWrites, server } from "../test/server";
import { PlayerEmailAlertPreferences, PlayerExisting } from "../types/Players";
import Players, { ManagePlayerModal } from "./Players";

const { Blake, Casey } = PLAYERS;
const noAlerts: PlayerEmailAlertPreferences = { rsvp_all_debug: false, rsvp_all: false, rsvp_hosted: false };
const casey: PlayerExisting = {
  user_id: Casey,
  given_name: "Casey",
  family_name: "Example",
  email: "casey@example.com",
  phone_number: "+15555550123",
  groups: ["player"],
};
const host: PlayerExisting = { ...casey, groups: ["player", "host"] };
const admin: PlayerExisting = { ...casey, groups: ["player", "admin"] };

function serveAlerts(alerts: PlayerEmailAlertPreferences | "error") {
  server.use(
    http.get(`${API}/api/alerts/player`, () =>
      alerts === "error" ? HttpResponse.json({}, { status: 500 }) : HttpResponse.json(alerts)
    )
  );
}

type FormProps = ComponentProps<typeof ManagePlayerModal>;
type WithoutClose<T> = T extends unknown ? Omit<T, "close"> : never;
function openForm(props: WithoutClose<FormProps>) {
  const close = vi.fn();
  return { close, ...renderWithProviders(<ManagePlayerModal {...(props as FormProps)} close={close} />) };
}
const openCreate = () => openForm({ task: "Create" });
const openModify = (player: PlayerExisting) =>
  openForm({ task: "Modify", player, playerAttrib: playersGroups.Users[Casey] });
const openProfile = (player = casey) =>
  openForm({
    task: "ModifySelf",
    player: { ...player, accessToken: "fake-access-token" },
    resetManagePlayerModal: vi.fn(),
  });

const button = (name: string) => screen.getByRole("button", { name });
const field = (label: string) => screen.getByLabelText(label);
const box = (name: string) => screen.findByRole("checkbox", { name });
const hostedAlerts = "RSVPs for Events I'm hosting";

beforeEach(() => {
  signInAs("Avery", ["admin"]);
  vi.spyOn(console, "error").mockImplementation(() => {});
  server.use(http.get(`${API}/api/players`, () => HttpResponse.json(playersGroups)));
  serveAlerts(noAlerts);
});

describe("Add a player", () => {
  it("needs a first name and a valid email, then sends the player", async () => {
    const requests = captureWrites("player", 201, playersGroups);
    const { user, close } = openCreate();
    expect(button("Create Player")).toBeDisabled();
    await user.type(field("First Name"), "Emery");
    expect(button("Create Player")).toBeDisabled();
    await user.type(field("Email"), "Emery@Example");
    expect(button("Create Player")).toBeDisabled();
    await user.type(field("Email"), ".com");
    await user.type(field("Last Name"), "Example");
    await user.type(field("Phone"), "5555550199");
    await user.click(await box("host"));
    await user.click(button("Create Player"));
    await waitFor(() => expect(close).toHaveBeenCalled());
    expect(requests).toHaveLength(1);
    expect(requests[0].method).toBe("POST");
    expect(requests[0].body).toEqual({
      given_name: "Emery",
      family_name: "Example",
      email: "emery@example.com",
      phone_number: "+15555550199",
      groups: ["player", "host"],
    });
  });

  it("leaves out a blank last name and phone", async () => {
    const requests = captureWrites("player", 201, playersGroups);
    const { user, close } = openCreate();
    await user.type(field("First Name"), "Emery");
    await user.type(field("Email"), "emery@example.com");
    await user.click(button("Create Player"));
    await waitFor(() => expect(close).toHaveBeenCalled());
    expect(requests[0].body).toEqual({ given_name: "Emery", email: "emery@example.com", groups: ["player"] });
  });

  it("stays open when saving fails, and can be tried again", async () => {
    captureWrites("player", 502, "Internal server error");
    const { user, close } = openCreate();
    await user.type(field("First Name"), "Emery");
    await user.type(field("Email"), "emery@example.com");
    await user.click(button("Create Player"));
    expect(await screen.findByText("Create Player Failed")).toBeInTheDocument();
    expect(close).not.toHaveBeenCalled();

    const retry = captureWrites("player", 201, playersGroups);
    await user.click(button("Create Player"));
    await waitFor(() => expect(close).toHaveBeenCalled());
    expect(retry[0].body.given_name).toBe("Emery");
  });
});

describe("Edit a player", () => {
  it("keeps every field when nothing is edited, and leaves alerts alone", async () => {
    const requests = captureWrites("player", 201, playersGroups);
    const alertRequests = captureWrites("alerts/player", 201);
    const { user, close } = openModify(host);
    expect(await box(hostedAlerts)).not.toBeChecked();
    await user.click(button("Update Player"));
    await waitFor(() => expect(close).toHaveBeenCalled());
    expect(requests).toHaveLength(1);
    expect(requests[0].method).toBe("PUT");
    expect(requests[0].body).toEqual(host);
    expect(alertRequests).toEqual([]);
  });

  it("sends changed details and groups", async () => {
    const requests = captureWrites("player", 201, playersGroups);
    const { user, close } = openModify(casey);
    await user.clear(field("First Name"));
    expect(button("Update Player")).toBeDisabled();
    await user.type(field("First Name"), "Cass");
    await user.clear(field("Last Name"));
    await user.clear(field("Phone")); // the API removes a phone number that is left out
    await user.click(await box("organizer"));
    await user.click(await box("player"));
    await user.click(button("Update Player"));
    await waitFor(() => expect(close).toHaveBeenCalled());
    expect(requests[0].body).toEqual({
      user_id: Casey,
      given_name: "Cass",
      family_name: "",
      email: "casey@example.com",
      groups: ["organizer"],
    });
  });

  it("stays open when saving fails", async () => {
    captureWrites("player", 502, "Internal server error");
    const { user, close } = openModify(casey);
    await user.click(button("Update Player"));
    expect(await screen.findByText("Modify Player Failed")).toBeInTheDocument();
    await waitFor(() => expect(button("Update Player")).toBeEnabled());
    expect(close).not.toHaveBeenCalled();
  });
});

describe("Email alerts", () => {
  it("offers only the alerts each group can have", async () => {
    const { unmount } = openModify(host);
    expect(await box(hostedAlerts)).toBeInTheDocument();
    expect(screen.queryByRole("checkbox", { name: "All Event RSVPs" })).not.toBeInTheDocument();
    unmount();
    const second = openModify(admin);
    expect(await box("All Event RSVPs")).toBeInTheDocument();
    second.unmount();
    openModify(casey);
    await box("host"); // the form has loaded
    expect(screen.queryByText("Email Alert Subscriptions")).not.toBeInTheDocument();
  });

  it("allows one kind at a time and sends the change", async () => {
    serveAlerts({ ...noAlerts, rsvp_all: true });
    captureWrites("player", 201, playersGroups);
    const requests = captureWrites("alerts/player", 201);
    const { user, close } = openModify(admin);
    await waitFor(async () => expect(await box("All Event RSVPs")).toBeChecked());
    await user.click(await box(hostedAlerts));
    expect(await box("All Event RSVPs")).not.toBeChecked();
    await user.click(button("Update Player"));
    await waitFor(() => expect(close).toHaveBeenCalled());
    expect(requests.map(({ body }) => body)).toEqual([
      { user_id: Casey, alert_subscriptions: { ...noAlerts, rsvp_hosted: true } },
    ]);
  });

  it("are not switched off when they could not be loaded", async () => {
    serveAlerts("error");
    captureWrites("player", 201, playersGroups);
    const requests = captureWrites("alerts/player", 201);
    const { user, close } = openModify(host);
    expect(await screen.findByText("Error Fetching Alert Subscriptions")).toBeInTheDocument();
    await user.click(button("Update Player"));
    await waitFor(() => expect(close).toHaveBeenCalled());
    expect(requests).toEqual([]);
  });

  it("keeps the form open when only the alerts fail to save", async () => {
    captureWrites("player", 201, playersGroups);
    captureWrites("alerts/player", 502, "Internal server error");
    const { user, close } = openModify(host);
    await user.click(await box(hostedAlerts));
    await user.click(button("Update Player"));
    expect(await screen.findByText("Update Alerts Failed")).toBeInTheDocument();
    expect(close).not.toHaveBeenCalled();
  });
});

describe("Edit your own profile", () => {
  beforeEach(() => {
    signInAs("Casey");
    // The real hook also provides this
    authState.refreshTokens = vi.fn(async () => {});
  });

  it("sends your access token and does not offer groups", async () => {
    const requests = captureWrites("player/self", 201, { response: { CodeDeliveryDetailsList: [] } }); // no code sent
    const { user, close } = openProfile();
    expect(screen.queryByText("Group Membership")).not.toBeInTheDocument();
    await user.clear(field("First Name"));
    await user.type(field("First Name"), "Cass");
    await user.click(button("Update"));
    await waitFor(() => expect(close).toHaveBeenCalled());
    expect(screen.queryByLabelText("Email Verification Code")).not.toBeInTheDocument();
    expect(authState.refreshTokens).toHaveBeenCalled(); // shows the new name in the menu
    expect(requests[0].method).toBe("PUT");
    expect(requests[0].body).toEqual({ ...casey, given_name: "Cass", accessToken: "fake-access-token" });
  });

  it("asks for the code after the email address changes", async () => {
    captureWrites("player/self", 201, { response: { CodeDeliveryDetailsList: [{ AttributeName: "email" }] } });
    const { user, close } = openProfile();
    await user.clear(field("Email"));
    await user.type(field("Email"), "cass@example.com");
    await user.click(button("Update"));
    expect(await screen.findByLabelText("Email Verification Code")).toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, 100)); // anything still running could close it
    expect(close).not.toHaveBeenCalled();
  });

  it("stays open when saving fails", async () => {
    captureWrites("player/self", 400, "Error updating attributes");
    const { user, close } = openProfile();
    await user.click(button("Update"));
    expect(await screen.findByText("Modify Profile Failed")).toBeInTheDocument();
    await waitFor(() => expect(button("Update")).toBeEnabled());
    expect(close).not.toHaveBeenCalled();
  });
});

describe("Players page", () => {
  beforeEach(() => server.use(http.get(`${API}/api/alerts`, () => HttpResponse.json({}))));

  it("lets admins add and edit players", async () => {
    const { user } = renderWithProviders(<Players />);
    const rows = await screen.findAllByRole("button", { name: "Edit" });
    expect(rows).toHaveLength(Object.keys(playersGroups.Users).length);
    await user.click(rows[1]); // sorted by first name
    expect(await screen.findByLabelText("Email")).toHaveValue(playersGroups.Users[Blake].attrib.email);
    await user.click(button("Cancel"));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await user.click(button("New Player"));
    expect(await screen.findByLabelText("Email")).toHaveValue("");
  });

  it("hides both from other players", async () => {
    signInAs("Casey", ["player"]);
    renderWithProviders(<Players />);
    expect(await screen.findByText("blake@example.com")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "New Player" })).not.toBeInTheDocument();
  });

  it("disables both on the dev site, which shares prod's accounts", async () => {
    vi.stubEnv("MODE", "development");
    renderWithProviders(<Players />);
    for (const edit of await screen.findAllByRole("button", { name: "Edit" })) expect(edit).toBeDisabled();
    expect(button("New Player")).toBeDisabled();
    vi.unstubAllEnvs();
  });
});
