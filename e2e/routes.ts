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
  /** Open it as a signed-in user with no vault yet, or a locked one. Default: signed out, so a guest. */
  user?: 'no-vault' | 'locked';
}

// By default nobody is signed in. Sign-in is off for now (SIGN_IN_REQUIRED), so
// they continue as a guest with no vault yet: screens in (app), and sign-in
// itself, redirect to creating one. vault.spec.ts and people.spec.ts cover
// (app) with an unlocked vault.
export const ROUTES: readonly E2ERoute[] = [
  { file: '(app)/index.tsx', path: '/', heading: 'Create your passphrase', title: 'Create your passphrase · Mirel' },
  {
    file: '(app)/person/new.tsx',
    path: '/person/new',
    heading: 'Create your passphrase',
    title: 'Create your passphrase · Mirel',
  },
  {
    file: '(app)/person/[id]/index.tsx',
    path: '/person/e2e-person',
    heading: 'Create your passphrase',
    title: 'Create your passphrase · Mirel',
  },
  {
    file: '(app)/person/[id]/edit.tsx',
    path: '/person/e2e-person/edit',
    heading: 'Create your passphrase',
    title: 'Create your passphrase · Mirel',
  },
  {
    file: '(app)/person/[id]/note/new.tsx',
    path: '/person/e2e-person/note/new',
    heading: 'Create your passphrase',
    title: 'Create your passphrase · Mirel',
  },
  {
    file: '(app)/person/[id]/note/[noteId].tsx',
    path: '/person/e2e-person/note/e2e-note',
    heading: 'Create your passphrase',
    title: 'Create your passphrase · Mirel',
  },
  { file: 'sign-in.tsx', path: '/sign-in', heading: 'Create your passphrase', title: 'Create your passphrase · Mirel' },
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
