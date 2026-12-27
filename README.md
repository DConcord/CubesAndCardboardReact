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

Sandbox: npm run e2e:login (once; repeat only if the saved login stops working), then npm run e2e

Dev: npm run e2e:dev (asks you to sign in every time)

These use the real site and API. Run them after deploying to that environment.

- Sign in with an account in the admin and player groups. Paste the emailed link into the window the command opens.
- The sandbox login is saved in e2e/.auth/ and is ignored by git. Treat it like a password. Failure traces in test-results/ can contain login tokens too.
- Tests create their own events, labeled [E2E ...], and remove them even when a test fails. They stop before writing if anyone else would be emailed.
- Dev uses real accounts, so its login is revoked and deleted after each run. If a dev run is interrupted, run: npx playwright test --project=dev-logout
- Never add prod: these tests write data.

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
