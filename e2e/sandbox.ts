import fs from "node:fs";
import path from "node:path";

// Fixed on purpose. These tests write data, so they must never be pointed at dev or prod:
// dev shares prod accounts, and event changes there can email real players.
export const SANDBOX_URL = "https://sandbox-events.dissonantconcord.com";
export const SANDBOX_CLIENT_ID = "7qhue802nk5trct5ahd3ece3qp";

const AUTH_DIR = path.resolve("e2e/.auth");
export const SESSION_FILE = path.join(AUTH_DIR, "sandbox.json");
/** IDs of events the tests created, so an interrupted run can be cleaned up by the next one. */
export const JOURNAL_FILE = path.join(AUTH_DIR, "created-events.json");

export type User = { id: string; name: string; groups: string[]; idToken: string };

type StoredItem = { name: string; value: string };

/** Reads the signed-in user from the app's localStorage entries, or undefined if signed out. */
export function readUser(items: StoredItem[]): User | undefined {
  const prefix = `CognitoIdentityServiceProvider.${SANDBOX_CLIENT_ID}.`;
  const idToken = items.find(({ name }) => name.startsWith(prefix) && name.endsWith(".idToken"))?.value;
  if (!idToken) return undefined;
  const claims = JSON.parse(Buffer.from(idToken.split(".")[1], "base64url").toString());
  if (claims.aud !== SANDBOX_CLIENT_ID) throw new Error("This login is not for sandbox");
  return { id: claims.sub, name: claims.given_name, groups: claims["cognito:groups"] ?? [], idToken };
}

export function writePrivateFile(file: string, content: string) {
  fs.mkdirSync(AUTH_DIR, { recursive: true, mode: 0o700 });
  fs.writeFileSync(file, content, { mode: 0o600 });
  fs.chmodSync(file, 0o600);
}
