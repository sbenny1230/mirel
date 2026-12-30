# Web end-to-end tests

Playwright tests that run against the real production web build of Mirel.
They catch what Jest component tests can't: the app failing to load, broken
routes, and accessibility problems such as colour contrast, page titles,
heading structure and landmarks.

## What runs

- `routes.spec.ts`: every screen in `src/app/` is listed in `routes.ts`, the app
  loads with no console errors, and every route renders its heading and title.
- `accessibility.spec.ts`: an [axe-core](https://github.com/dequelabs/axe-core)
  scan of every route against WCAG 2.2 AA (`wcag2a`, `wcag2aa`, `wcag21aa`,
  `wcag22aa`). `serious` and `critical` violations fail the test; `moderate`
  and `minor` ones are printed as warnings and added to the report.
- `vault.spec.ts`: the whole vault journey with real encryption: create it,
  reload and unlock, then recover it with the code. Checks that no passphrase
  or recovery code is sent or stored.
- `people.spec.ts`: add, view, edit and delete a person on top of a new vault,
  with an axe scan of each people screen, and make and switch to a second space.
  Checks that nothing readable about the
  person is pushed to the server.

Each test runs twice, in the `light` and `dark` colour schemes.

## Run it locally

```bash
npx playwright install chromium   # once
npm run test:e2e
```

Playwright runs `npx expo export --platform web` and then `npx expo serve` on
port 8082 (set `E2E_PORT` to change it). If a server is already running on
that port, it's reused, so stop it (or delete `dist/`) after changing app code.

Useful flags: `npm run test:e2e -- --project light`, `--ui`, `--headed`.
To open a failure's trace: `npx playwright show-trace test-results/<test>/trace.zip`.

## No real backend

The E2E build never talks to Supabase:

- `playwright.config.ts` sets placeholder `EXPO_PUBLIC_SUPABASE_URL` and
  `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` values for the export, because
  `src/lib/supabase.ts` throws at import time without them. The URL uses the
  reserved `.invalid` domain, so it can't resolve to a real server.
- `supabase-mock.ts` intercepts every request with `page.route`: Supabase calls
  get fixture responses (no signed-in user, empty tables), and any other
  request that leaves the local server is blocked.

For screens behind sign-in, set `user` in `routes.ts` (or call
`mockSignedInUser`), which adds a fake session and in-memory vault tables.

Add fixtures to `supabase-mock.ts` as screens start reading data.

## Adding a screen

Add it to `ROUTES` in `routes.ts`, with its URL, the accessible name of its
header and its browser tab title (set with `<Head>` from `expo-router/head`).
The route-list test fails until you do. For dynamic routes, fill in the
segments with fixture values.

## In CI

The `e2e` job in `.github/workflows/nightly.yml` runs nightly, not on every PR.
A failure opens or updates the "Nightly checks failing" issue, and the
Playwright HTML report and traces are uploaded as the `playwright-report`
workflow artifact.
