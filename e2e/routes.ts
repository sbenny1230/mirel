/**
 * Every screen in src/app/, with the heading a user sees when it loads.
 *
 * This is the single list the end-to-end smoke tests and the axe scan walk.
 * When you add a screen, add it here: routes.spec.ts fails until every
 * route file in src/app/ is listed.
 */
export interface E2ERoute {
  /** Route file, relative to src/app/. */
  file: string;
  /** URL path to open. Fill in dynamic segments with fixture values. */
  path: string;
  /** Accessible name of the screen's header (accessibilityRole="header"). */
  heading: string;
  /** Browser tab title, set with <Head> from expo-router/head (WCAG 2.4.2). */
  title: string;
}

export const ROUTES: readonly E2ERoute[] = [{ file: 'index.tsx', path: '/', heading: 'Mirel', title: 'Mirel' }];
