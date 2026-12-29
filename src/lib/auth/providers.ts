export type AuthProvider = 'apple' | 'google';

/** Google OAuth client IDs. Public values, set as EAS environment variables. */
export interface AuthConfig {
  /** Web client ID. Android and iOS send it as the ID token's audience. */
  googleWebClientId?: string | undefined;
  /** iOS client ID. Needed for Google sign-in on iOS. */
  googleIosClientId?: string | undefined;
}

const nonEmpty = (value: string | undefined) => (value?.trim() ? value.trim() : undefined);

/**
 * Reads the client IDs. Each `process.env.EXPO_PUBLIC_*` is written out in
 * full because Expo inlines them into the bundle only when accessed directly.
 */
export function readAuthConfig(): AuthConfig {
  return toAuthConfig(process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID, process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID);
}

/** Trims the IDs; blank counts as unset. */
export function toAuthConfig(webClientId: string | undefined, iosClientId: string | undefined): AuthConfig {
  return { googleWebClientId: nonEmpty(webClientId), googleIosClientId: nonEmpty(iosClientId) };
}

export type AuthPlatform = 'ios' | 'android' | 'web' | (string & {});

/**
 * The sign-in buttons to show, in order.
 *
 * - Web: Apple and Google, through Supabase's OAuth redirect (configured in
 *   the Supabase dashboard, so no client ID is needed here).
 * - iOS: Apple when the device supports it, Google when both client IDs are set.
 * - Android: Google when the web client ID is set. No Apple on Android.
 */
export function availableProviders(
  platform: AuthPlatform,
  config: AuthConfig,
  appleAvailable: boolean,
): AuthProvider[] {
  switch (platform) {
    case 'web':
      return ['apple', 'google'];
    case 'ios': {
      const providers: AuthProvider[] = appleAvailable ? ['apple'] : [];
      if (config.googleWebClientId && config.googleIosClientId) providers.push('google');
      return providers;
    }
    case 'android':
      return config.googleWebClientId ? ['google'] : [];
    default:
      return [];
  }
}

/** Development-only hints for missing client IDs. IDs are public, but none are echoed anyway. */
export function missingConfigWarnings(platform: AuthPlatform, config: AuthConfig): string[] {
  const warnings: string[] = [];
  if ((platform === 'ios' || platform === 'android') && !config.googleWebClientId) {
    warnings.push('Google sign-in is hidden: EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID is not set.');
  }
  if (platform === 'ios' && !config.googleIosClientId) {
    warnings.push('Google sign-in is hidden on iOS: EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID is not set.');
  }
  return warnings;
}
