import fs from "node:fs";
import path from "node:path";

// The only places these tests can run. They write data, so prod must never be added.
export const ENVIRONMENTS = {
  sandbox: {
    url: "https://sandbox-events.dissonantconcord.com",
    clientId: "7qhue802nk5trct5ahd3ece3qp",
    titleSuffix: "SANDBOX",
  },
  // Dev has its own events but uses real accounts, so its session is never kept:
  // it is revoked and deleted after every run (see logout.teardown.ts).
  dev: {
    url: "https://eventsdev.dissonantconcord.com",
    clientId: "3q0ai90l93c5rca1e8uaevkrcv",
    titleSuffix: "DEV",
  },
} as const;
export type EnvName = keyof typeof ENVIRONMENTS;

const AUTH_DIR = path.resolve("e2e/.auth");
/** The admin login runs most tests; the player login proves what a non-admin cannot do. */
export type Role = "admin" | "player";
export const sessionFile = (env: EnvName, role: Role = "admin") =>
  path.join(AUTH_DIR, role === "admin" ? `${env}.json` : `${env}-${role}.json`);
/** IDs of events the tests created, so an interrupted run can be cleaned up by the next one. */
export const journalFile = (env: EnvName) => path.join(AUTH_DIR, `${env}-created-events.json`);

export type User = { id: string; name: string; email: string; groups: string[]; idToken: string; accessToken: string; refreshToken?: string };
type StoredItem = { name: string; value: string };

/** Reads the signed-in user from the app's localStorage entries, or undefined if signed out. */
export function readUser(env: EnvName, items: StoredItem[]): User | undefined {
  const { clientId } = ENVIRONMENTS[env];
  const stored = (suffix: string) =>
    items.find(({ name }) => name.startsWith(`CognitoIdentityServiceProvider.${clientId}.`) && name.endsWith(suffix))
      ?.value;
  const idToken = stored(".idToken");
  if (!idToken) return undefined;
  const claims = JSON.parse(Buffer.from(idToken.split(".")[1], "base64url").toString());
  if (claims.aud !== clientId) throw new Error(`This login is not for ${env}`);
  return {
    id: claims.sub,
    name: claims.given_name,
    email: claims.email,
    groups: claims["cognito:groups"] ?? [],
    idToken,
    accessToken: stored(".accessToken")!,
    refreshToken: stored(".refreshToken"),
  };
}

export function writePrivateFile(file: string, content: string) {
  fs.mkdirSync(AUTH_DIR, { recursive: true, mode: 0o700 });
  fs.writeFileSync(file, content, { mode: 0o600 });
  fs.chmodSync(file, 0o600);
}
