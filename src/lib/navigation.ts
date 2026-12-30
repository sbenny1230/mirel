import { router, type Href } from 'expo-router';

/** Closes a sheet or goes back; opens `fallback` if there's nowhere to go back to (a deep link or reload). */
export function goBack(fallback: Href = '/'): void {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}
