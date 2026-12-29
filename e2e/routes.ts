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
  /** Open it as a signed-in user with no vault yet, or a locked one. Default: signed out. */
  user?: 'no-vault' | 'locked';
}

// By default nobody is signed in, so screens in (app) show the sign-in screen
// they redirect to. vault.spec.ts covers them with an unlocked vault.
export const ROUTES: readonly E2ERoute[] = [
  { file: '(app)/index.tsx', path: '/', heading: 'Sign in to Mirel', title: 'Sign in · Mirel' },
  { file: '(app)/person/new.tsx', path: '/person/new', heading: 'Sign in to Mirel', title: 'Sign in · Mirel' },
  {
    file: '(app)/person/[id]/index.tsx',
    path: '/person/e2e-person',
    heading: 'Sign in to Mirel',
    title: 'Sign in · Mirel',
  },
  {
    file: '(app)/person/[id]/edit.tsx',
    path: '/person/e2e-person/edit',
    heading: 'Sign in to Mirel',
    title: 'Sign in · Mirel',
  },
  { file: 'sign-in.tsx', path: '/sign-in', heading: 'Sign in to Mirel', title: 'Sign in · Mirel' },
  // Without a `code` the callback can't finish, so it shows its error state.
  { file: 'auth/callback.tsx', path: '/auth/callback', heading: "Sign-in didn't finish", title: 'Signing in · Mirel' },
  {
    file: 'create-vault.tsx',
    path: '/create-vault',
    heading: 'Create your passphrase',
    title: 'Create your passphrase · Mirel',
    user: 'no-vault',
  },
  { file: 'unlock.tsx', path: '/unlock', heading: 'Unlock Mirel', title: 'Unlock Mirel · Mirel', user: 'locked' },
  {
    file: 'recover.tsx',
    path: '/recover',
    heading: 'Use your recovery code',
    title: 'Use your recovery code · Mirel',
    user: 'locked',
  },
];
