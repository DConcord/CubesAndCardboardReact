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

## Branches

Never push directly to the main branch (currently named `master`). Every change reaches it through a pull request from `dev`.

## Automated tests

npm run test (run once)

npm run test:watch (re-run on save)

Tests use a fake API and fake sign-in. They never contact sandbox, dev or prod: any request without a fake response fails the test.

### Browser tests (sandbox and dev)

npx playwright install chromium (once per computer)

Sandbox: npm run e2e

- First sign in once with npm run e2e:login (admin). Repeat only if the saved login stops working.
- npm run e2e:permissions checks that the API refuses players who try admin actions. It also needs npm run e2e:login:player (player), and must not run at the same time as npm run e2e.

Dev: npm run e2e:dev (asks you to sign in every time)

These use the real site and API. Run them after deploying to that environment.

- The admin account must be in the admin and player groups. The player account must be in the player group only. Paste the emailed link into the window the command opens.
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
