import { PLAYERS } from "./fixtures";

type Role = "admin" | "host" | "player" | "organizer";

const signedOut = { signInStatus: "NOT_SIGNED_IN", tokens: undefined, tokensParsed: undefined };

// Value returned by the mocked usePasswordless() (see setup.ts)
export let authState: Record<string, unknown> = signedOut;

export function signOut() {
  authState = signedOut;
}

export function signInAs(name: keyof typeof PLAYERS, groups: Role[] = ["player"]) {
  authState = {
    signInStatus: "SIGNED_IN",
    tokens: { idToken: "fake-id-token" },
    tokensParsed: {
      idToken: { sub: PLAYERS[name], given_name: name, "cognito:groups": groups },
      accessToken: {},
      expireAt: new Date("2099-01-01"),
    },
  };
}
