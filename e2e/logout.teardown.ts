import fs from "node:fs";
import { ENVIRONMENTS, readUser, sessionFile } from "./environments";
import { expect, test } from "./test";

// Runs after the dev tests, pass or fail: dev uses real accounts, so no session is kept.
test("revoke and delete the session", async ({ env, request }) => {
  const file = sessionFile(env);
  if (!fs.existsSync(file)) return;
  const { origins } = JSON.parse(fs.readFileSync(file, "utf8"));
  fs.rmSync(file);
  const refreshToken = readUser(env, origins.flatMap((o: any) => o.localStorage))?.refreshToken;
  if (!refreshToken) return;
  const response = await request.post("https://cognito-idp.us-east-1.amazonaws.com/", {
    headers: {
      "Content-Type": "application/x-amz-json-1.1",
      "X-Amz-Target": "AWSCognitoIdentityProviderService.RevokeToken",
    },
    data: JSON.stringify({ Token: refreshToken, ClientId: ENVIRONMENTS[env].clientId }),
  });
  expect(response.ok(), `The session was deleted here but not revoked: ${response.status()}`).toBe(true);
});
