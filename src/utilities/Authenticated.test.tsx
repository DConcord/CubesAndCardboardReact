import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { authState, signInAs } from "../test/auth";
import { PLAYERS } from "../test/fixtures";
import { renderWithProviders } from "../test/render";
import Authenticated, { authenticated } from "./Authenticated";

type Args = Parameters<typeof authenticated>[0];
const check = (rules: Partial<Args> = {}) => authenticated({ ...(authState as Args), ...rules });

describe("authenticated", () => {
  it("rejects signed-out users", () => {
    expect(check()).toBe(false);
    expect(check({ group: ["player"] })).toBe(false);
  });

  it("rejects tokens while sign-in is still in progress", () => {
    signInAs("Avery", ["admin"]);
    expect(check({ signInStatus: "CHECKING" })).toBe(false);
  });

  it("requires a matching group", () => {
    signInAs("Casey", ["player"]);
    expect(check()).toBe(true);
    expect(check({ group: ["admin"] })).toBe(false);
    expect(check({ group: ["admin", "player"] })).toBe(true);
  });

  it("rejects a group check when the token has no groups", () => {
    signInAs("Casey", ["player"]);
    delete (authState as any).tokensParsed.idToken["cognito:groups"];
    expect(check({ group: ["player"] })).toBe(false);
  });

  it("requires every supplied rule to match", () => {
    signInAs("Casey", ["player"]);
    expect(check({ user_id: [PLAYERS.Casey], given_name: ["Casey"], group: ["player"] })).toBe(true);
    expect(check({ user_id: [PLAYERS.Drew], group: ["player"] })).toBe(false);
    expect(check({ given_name: ["Drew"], group: ["player"] })).toBe(false);
  });
});

describe("<Authenticated>", () => {
  it("only renders children for allowed users", () => {
    signInAs("Casey", ["player"]);
    renderWithProviders(
      <>
        <Authenticated group={["player"]}>player content</Authenticated>
        <Authenticated group={["admin"]}>admin content</Authenticated>
      </>
    );
    expect(screen.getByText("player content")).toBeInTheDocument();
    expect(screen.queryByText("admin content")).not.toBeInTheDocument();
  });
});
