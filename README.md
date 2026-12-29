# CubesAndCardboard React Components

## Init

Node.js 22.13 or later (22 LTS), or 24 and later

npm install

## Local dev webserver

run a local webserver on http://localhost:8080

npm run dev

npm run dev:test

npm run sandbox

Toggle VITE_API_URL in ./src/env/.env.development

## Old and new look

The redesign lives in src/table. Environments with VITE_LOOK_TOGGLE=true (sandbox and dev for now) open in the new look and show a "Switch to old look" button. In the new look, a "Colors" button steps through the trial palettes in src/table/palettes.scss. An "Events" button previews the two pages people see when they have no upcoming events, and goes back to the real events on refresh. The look and colors are remembered in that browser. Everywhere else always shows the old look, even if the browser has a saved choice. Most browser tests use the old look; e2e/new-look.spec.ts covers the new one.

## Branches

Never push directly to the main branch (currently named `master`). Every change reaches it through a pull request from `dev`.

Do not leave finished work only on `dev`. Once it is final and tested, open a pull request to the main branch, even if nothing needs deploying.

## Automated tests

npm run test (run once)

npm run test:watch (re-run on save)

Tests use a fake API and fake sign-in. They never contact sandbox, dev or prod: any request without a fake response fails the test.

### API contract

The tests check every API request they make against swagger.yaml from CubesAndCardboardAPI, so React and the API cannot drift apart unnoticed. Only the API commit is stored here, in contract/source.json. The tests download the contract at that commit and cache it in contract/.cache, so the first run after a pin change needs internet access.

To move the pin to the latest API dev branch and see what changed:

npm run contract:update

To use another version, add it: npm run contract:update -- (tag, branch or commit)

Then run the tests and commit contract/source.json.

Deploy a new API field before React starts sending it: the API rejects fields it does not know.

### Browser tests (sandbox and dev)

npx playwright install chromium (once per computer)

Google Chrome must be installed too. The sign-in window uses it, because macOS does not share its saved passkeys with Playwright's Chromium.

Sandbox: npm run e2e

- First sign in once with npm run e2e:login (admin). Repeat only if the saved login stops working.
- It tests the old look, then the new one. npm run e2e:new-look runs only the new-look tests, and must not run at the same time as npm run e2e.
- npm run e2e:permissions checks that the API refuses players who try admin actions. It also needs npm run e2e:login:player (player), and must not run at the same time as npm run e2e.

Dev: npm run e2e:dev (asks you to sign in every time)

These use the real site and API. Run them after deploying to that environment.

- The admin account must be in the admin and player groups. The player account must be in the player group only. In the window the command opens, use a passkey or paste the emailed link.
- The sandbox logins are saved in e2e/.auth/ and are ignored by git. Treat them like passwords. Failure traces in test-results/ can contain login tokens too.
- Tests create their own events, labeled [E2E ...], and remove them even when a test fails. They stop before writing if anyone else would be emailed.
- The profile tests change the last name and email alerts of the signed-in sandbox account, then restore them. They never run on dev.
- Dev uses real accounts, so its login is revoked and deleted after each run. If a dev run is interrupted, run: npx playwright test --project=dev-logout
- Never run these on prod: they write data.

### Prod check

npm run smoke:prod

Run it after every prod deploy. It is signed out and view-only, so it needs no login and changes nothing. It does not replace signing in for a quick look.

## Build and Deploy to S3

aws sso login

### PROD

npm run deploy-prod

OR

npm run build

npx s3-spa-upload dist cnc-game-knights-frontend-prod

### DEV

npm run deploy-dev

OR

npm run build -- --mode development

npx s3-spa-upload dist cnc-game-knights-frontend-dev

### Sandbox

npm run deploy-sandbox
