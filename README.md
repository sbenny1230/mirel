# Mirel

<!-- TODO(owner): replace REPLACE_WITH_SONARQUBE_CLOUD_PROJECT_KEY (twice) with the key in sonar-project.properties. -->

[![Quality Gate Status](https://sonarcloud.io/api/project_badges/measure?project=REPLACE_WITH_SONARQUBE_CLOUD_PROJECT_KEY&metric=alert_status)](https://sonarcloud.io/summary/new_code?id=REPLACE_WITH_SONARQUBE_CLOUD_PROJECT_KEY)

Remember what matters to the people you love: likes, dislikes, favourite
moments, gift ideas, birthdays. Mirel nudges you to be intentional with them.

- **Private by design:** end-to-end encrypted, so the server only ever stores
  ciphertext. See [docs/security-model.md](docs/security-model.md).
- **Works offline:** edit anywhere, and changes sync across devices when
  you're back online.
- **One codebase:** Expo + TypeScript for iOS, Android and web
  (react-native-web).

## Stack

| Concern       | Choice                                                      |
| ------------- | ----------------------------------------------------------- |
| App           | Expo SDK 58, Expo Router, TypeScript (strict)               |
| Crypto        | libsodium via `react-native-libsodium` (wasm on web)        |
| Local storage | `expo-sqlite`, storing encrypted rows                       |
| Sync          | Custom encrypted-record sync ([src/lib/sync](src/lib/sync)) |
| Backend       | Supabase (Auth, Postgres + RLS) on the free tier            |

## Getting started

```bash
npm install
npx eas login                # once; env vars are stored in Expo, not in files
npm start                    # press w for web (or: npm run web)
npm run check                # typecheck, lint, format, dead code, tests
```

`npm start`/`web`/`ios`/`android` fetch environment variables from Expo
(EAS) for the `development` environment and keep them in memory only. Extra
args are forwarded (`npm start -- --clear`); use `EAS_ENV=preview npm start`
for another environment. There are no local `.env` files: Expo's automatic
`.env` loading is turned off, and `.env*` is gitignored.

Native modules (libsodium, SQLite) mean iOS and Android need a **development
build**, not Expo Go: `npx expo run:android`, or
`npx eas-cli@latest build --profile development`.

### Supabase setup

1. Create a free project at [supabase.com](https://supabase.com).
2. Run every file in [`supabase/migrations`](supabase/migrations) in name
   order, either in the SQL editor or with `npx supabase db push`.
3. Store the project URL and **publishable** key as EAS environment variables
   (`EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`) in the
   Expo dashboard or with `npx eas env:set`. Never put the secret/service-role
   key in the app.

### Sign-in setup (Apple and Google)

The code is in [`src/lib/auth`](src/lib/auth). iOS and Android use the
provider's native sheet, so they need a development build, not Expo Go. Web
uses a full-page redirect that comes back to `/auth/callback`.

| EAS environment variable           | Value                        | Without it                                      |
| ---------------------------------- | ---------------------------- | ----------------------------------------------- |
| `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` | Google OAuth client, **Web** | No Google button on iOS or Android              |
| `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` | Google OAuth client, **iOS** | No Google button on iOS; rebuild after a change |

These IDs are public, not secrets. A development build logs a warning for
each one that's missing.

1. In Google Cloud, create OAuth clients for Web, iOS (bundle IDs `app.mirel`
   and `app.mirel.dev`) and Android (the same package names, plus each signing
   key's SHA-1).
2. In Supabase, under Authentication > Providers, turn on Google and list the
   web and iOS client IDs. Turn on Apple and list both bundle IDs, plus the
   Services ID and secret that the web redirect needs. Leave "Skip nonce
   checks" off: the app sends a nonce with every native sign-in.
3. In Supabase, under Authentication > Providers, turn **off** Email. Mirel
   doesn't use it, and leaving it on could let someone register a password for
   another person's address before they first sign in.
4. In Supabase, under Authentication > URL Configuration, allow
   `https://<your web host>/auth/callback` as a redirect URL.

### Email reminders

Opt-in reminder emails are generic ("You have a reminder in Mirel. Open the
app to see it."). The server stores only the dates to send on, never who or
what a reminder is for. The pieces:

- [`20261210000000_email_reminders.sql`](supabase/migrations/20261210000000_email_reminders.sql):
  `user_settings` (the opt-in flag) and `reminder_dates`, readable only by
  their owner. The app writes through `set_email_reminders(enabled)` and
  `replace_reminder_dates(dates)` (at most 400 dates, today to 13 months
  ahead, UTC).
- [`supabase/functions/send-reminders`](supabase/functions/send-reminders):
  sends one email per user per day through [Resend](https://resend.com).
  Running it twice on the same day doesn't send twice.
- [`supabase/functions/unsubscribe-reminders`](supabase/functions/unsubscribe-reminders):
  the signed link in every email. It turns reminders off with no login, and
  supports one-click unsubscribe in mail clients.
- [`20261210000001_schedule_send_reminders.sql`](supabase/migrations/20261210000001_schedule_send_reminders.sql):
  pg_cron calls `send-reminders` at 08:00, 09:00 and 10:00 UTC. The later
  runs retry anyone whose email failed.

One-time setup for a project (none of these values go in git):

1. In Resend, verify a sending domain and create an API key.
2. Set the function secrets. The unsubscribe secret signs the links, so use a
   long random value, and don't change it, or links in old emails stop
   working:
   ```bash
   npx supabase secrets set RESEND_API_KEY=re_... \
     REMINDER_EMAIL_FROM='Mirel <reminders@your-domain>' \
     REMINDER_UNSUBSCRIBE_SECRET="$(openssl rand -base64 48)"
   ```
3. Deploy the functions:
   `npx supabase functions deploy send-reminders unsubscribe-reminders`.
   Both have `verify_jwt = false` in `supabase/config.toml`: `send-reminders`
   checks for the project's secret key itself, and the unsubscribe link
   carries its own signature.
4. In the SQL editor, store the two Vault secrets the cron job reads:
   ```sql
   select vault.create_secret('https://<project-ref>.supabase.co', 'project_url');
   select vault.create_secret('<secret key, sb_secret_...>', 'secret_key');
   ```

### Database tests

Row-level security and the RPC functions are covered by
[pgTAP](https://pgtap.org) tests in [`supabase/tests`](supabase/tests). They
run against a throwaway local Supabase in Docker, never a real project:

```bash
npx supabase start           # needs Docker; first run downloads the images
npx supabase test db         # runs every file in supabase/tests
npx supabase stop
```

Each test acts as a real user with the helpers in
[`000-setup-test-helpers.sql`](supabase/tests/000-setup-test-helpers.sql):
`tests.create_user('alice')`, `tests.authenticate_as('alice')`,
`tests.sign_out()` and `tests.clear_authentication()`. Cover both sides: what
another user must **not** be able to do, and what the owner **can** do, so a
test can't pass just because everything is denied. CI runs them when
`supabase/` changes, and the nightly workflow runs them every night.

## Project layout

```
src/app/           Expo Router screens
src/lib/crypto/    E2EE primitives, vault (passphrase + recovery code), space keys
src/lib/sync/      Offline-first sync engine, SQLite store, Supabase transport
src/lib/model/     Typed people, notes, occasions and gifts on top of sync
src/lib/dates/     Occasion date rules: next occurrence, days until, upcoming list
supabase/          Database schema, row-level security, RPC functions
supabase/functions Edge Functions (Deno): reminder emails and unsubscribe
docs/              Security model
```

## Testing

UI tests use [React Native Testing Library](https://oss.callstack.com/react-native-testing-library/)
and find elements the way a screen reader does, by **role and accessible
name**:

```tsx
await renderWithProviders(<HomeScreen />);
expect(screen.getByRole('header', { name: 'Mirel' })).toBeOnTheScreen();
```

If a test can't find a control by role and name, the control usually isn't
accessible, so fix the component rather than reaching for a `testID`. Every
new screen or component ships with tests like this. Screen tests live in
`src/__tests__/app/` (files in `src/app/` become routes). The full rules,
including the accessibility checklist, are in [AGENTS.md](AGENTS.md).

### Web end-to-end and accessibility tests

Playwright loads every route of the production web build and runs an axe
WCAG 2.2 AA scan on it, in light and dark mode. Supabase is mocked, so no
backend or secrets are needed:

```bash
npx playwright install chromium   # once
npm run test:e2e
```

These run nightly in CI rather than on every PR. Details, including how to add
a new screen to the route list, are in [e2e/README.md](e2e/README.md).

## Code quality

`npm run check` runs everything CI runs (except Semgrep):

| Tool                              | What it enforces                                                                                | When            |
| --------------------------------- | ----------------------------------------------------------------------------------------------- | --------------- |
| TypeScript (strict)               | Types, incl. `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`                        | pre-commit, CI  |
| ESLint + typescript-eslint        | `strictTypeChecked`: no floating promises, unsafe `any`, needless conditions; zero warnings     | pre-commit, CI  |
| jest, testing-library             | Test hygiene; queries by role and name, no `*ByTestId`                                          | pre-commit, CI  |
| react-native-a11y                 | Valid accessibility roles, states, values and live regions; no nested touchables                | pre-commit, CI  |
| sonarjs                           | Bug patterns, cognitive complexity, duplicated branches, code smells                            | pre-commit, CI  |
| Prettier                          | Formatting                                                                                      | pre-commit, CI  |
| Jest + coverage thresholds        | Crypto and sync behaviour; coverage can't drop below 90% stmts / 80% branches                   | pre-push, CI    |
| fast-check                        | Property-based tests: crypto round-trips and tamper rejection, merge laws, HLC order            | pre-push, CI    |
| Stryker (`npm run test:mutation`) | Mutation testing of crypto, sync and model; fails below the score in `stryker.config.mjs`       | Nightly         |
| knip                              | Unused files, exports and dependencies                                                          | CI              |
| commitlint                        | [Conventional Commits](https://www.conventionalcommits.org) messages                            | commit-msg hook |
| Semgrep                           | Static analysis: security, secrets, React/TS bug patterns, Mirel E2EE rules                     | CI              |
| expo-doctor, npm audit            | Expo SDK compatibility, known-vulnerable dependencies                                           | CI              |
| SonarQube Cloud                   | Duplication, complexity, security hotspots, coverage trends; PR quality gate                    | CI              |
| pgTAP                             | Supabase row-level security and RPC permissions, per user and signed out                        | CI, nightly     |
| CodeQL                            | Security and quality queries for JavaScript/TypeScript                                          | CI, nightly     |
| Nightly workflow                  | Full check, mutation testing, audit incl. dev deps, OSV-Scanner, gitleaks (full history), pgTAP | 03:00 UTC       |
| Dependency review                 | Blocks PRs adding vulnerable (high+) or GPL/AGPL-licensed dependencies                          | CI (PRs)        |
| actionlint, zizmor                | Workflow syntax and shell errors; Actions security (injection, pinning)                         | CI (`.github/`) |
| OpenSSF Scorecard                 | Supply-chain practices score, in Security > Code scanning                                       | Weekly          |
| Dependabot                        | Weekly grouped dependency updates                                                               | GitHub          |

The [nightly workflow](.github/workflows/nightly.yml) catches problems that
appear without a code change. If any job (or that night's CodeQL run) fails, it
opens a "Nightly checks failing" issue labelled `nightly`, or comments on the
open one. The next green run comments and closes it. Run it any time from
**Actions → Nightly → Run workflow**.
