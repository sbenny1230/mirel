This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Agent routing (Claude Code)

Choose the subagent yourself; don't wait to be asked.

- **Lint and format**: handled automatically by hooks in `.claude/settings.json`. ESLint (with Prettier) runs on each edited file, and `tsc --noEmit` runs before the turn ends. Don't run these by hand just to check.
- **`checker`** (Haiku): delegate mechanical work such as fixing lint or type errors the hooks report, renames, import cleanup, and snapshot or fixture updates.
- **`security-auditor`** (Opus): run before finishing any change that touches `src/lib/crypto`, `src/lib/sync`, auth, Supabase RLS, sharing, or secrets.
- Both agents are user-level (`~/.claude/agents/`), so they're shared across projects. In this repo, treat `src/lib/crypto` and `src/lib/sync` as security-sensitive, and keep their E2EE and coverage rules.
- Everything else (features, logic, design) stays in the main session.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.config.ts` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md

## Accessibility

Every UI story must meet these rules. Reviewers will check them.

- Target **WCAG 2.2 AA**.
- Every interactive element has an accessible role (`accessibilityRole`) and label (`accessibilityLabel`, or visible text). Images and icons have a label, or are hidden from screen readers (`accessible={false}` / `importantForAccessibility="no"`) when purely decorative. Screen titles use `accessibilityRole="header"`.
- Touch targets are at least **44×44pt**. Use `hitSlop` only when the visual size can't grow.
- Respect dynamic type and font scaling: don't disable `allowFontScaling`, and don't put text in fixed-height containers that clip it.
- Text and icons meet contrast (4.5:1 for body text, 3:1 for large text and icons) in **both light and dark themes**. Use colours from `src/constants/theme.ts`.
- State is announced, not just shown: set `accessibilityState` (`disabled`, `selected`, `checked`, `expanded`, `busy`). Errors are announced (`accessibilityLiveRegion` / `AccessibilityInfo.announceForAccessibility`), not just coloured red.
- **Every new screen or component ships with React Native Testing Library tests that query by role and name** (see Testing).
- **Every new screen is added to `ROUTES` in `e2e/routes.ts`** (URL, header name, tab title), so the nightly Playwright run loads it and scans it with axe in light and dark mode. Give each screen a browser tab title with `<Head>` from `expo-router/head`. See `e2e/README.md`.

## Testing

- Jest with `jest-expo`. Run `npm test`, or `npm run test:coverage` for coverage.
- UI tests use **React Native Testing Library** (`@testing-library/react-native`). Render with `renderWithProviders` from `test/render-with-providers.tsx`, so screens get the same providers as the app. `render` is async: `await` it.
- Query the way a user (or screen reader) finds things: `getByRole('button', { name: 'Save' })`, then `getByLabelText` / `getByText`. **Don't use `testID`** unless nothing else works. A test that can't find a control by role and name usually means the control is inaccessible: fix the component, not the query.
- Screen tests go in `src/__tests__/app/`, mirroring the route path. They can't live in `src/app/`, because every file there becomes a route. Component and library tests sit next to the code in a `__tests__/` folder.
- Coverage: `src/lib/{crypto,sync,model}` has strict thresholds and `src/lib/dates` must stay at 100% (don't lower them). UI code has a floor too: 90% statements, functions and lines in `src/app` and `src/components`; branches 80% in `src/components` and 50% in `src/app` (raise it as screens gain tests). Raise thresholds as coverage grows; never lower them.
- Mock Supabase and other network services in tests; tests never hit a real backend.
- Web end-to-end tests (Playwright + axe) live in `e2e/` and run with `npm run test:e2e`. They run nightly, not in `npm run check`.
