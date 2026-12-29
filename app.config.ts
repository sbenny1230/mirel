import type { ExpoConfig } from 'expo/config';

/**
 * Two app variants, so a development build and the store build can sit side
 * by side on one device. APP_VARIANT=development is set by the `development`
 * profile in eas.json and by `npm start` (scripts/expo-with-cloud-env.js).
 * Anything else, including unset, is the production app.
 */
const IS_DEV = process.env.APP_VARIANT === 'development';

const BUNDLE_ID = IS_DEV ? 'app.mirel.dev' : 'app.mirel';

/**
 * Google sign-in on iOS needs the reversed iOS client ID as a URL scheme.
 * "123-abc.apps.googleusercontent.com" becomes
 * "com.googleusercontent.apps.123-abc". Without the client ID, the Google
 * plugin is left out (it refuses to run without a scheme) and the app hides
 * the Google button on iOS. Android only needs the web client ID, at runtime.
 */
const GOOGLE_IOS_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim();
const GOOGLE_CLIENT_SUFFIX = '.apps.googleusercontent.com';
const googleIosUrlScheme = GOOGLE_IOS_CLIENT_ID?.endsWith(GOOGLE_CLIENT_SUFFIX)
  ? `com.googleusercontent.apps.${GOOGLE_IOS_CLIENT_ID.slice(0, -GOOGLE_CLIENT_SUFFIX.length)}`
  : undefined;

const config: ExpoConfig = {
  name: IS_DEV ? 'Mirel (Dev)' : 'Mirel',
  slug: 'mirel',
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  scheme: IS_DEV ? 'mirel-dev' : 'mirel',
  userInterfaceStyle: 'automatic',
  ios: {
    bundleIdentifier: BUNDLE_ID,
    icon: './assets/expo.icon',
    // The Sign in with Apple capability. EAS Build turns it on for the app ID.
    usesAppleSignIn: true,
  },
  android: {
    package: BUNDLE_ID,
    adaptiveIcon: {
      backgroundColor: '#E6F4FE',
      foregroundImage: './assets/images/android-icon-foreground.png',
      backgroundImage: './assets/images/android-icon-background.png',
      monochromeImage: './assets/images/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
  },
  web: {
    output: 'server',
    favicon: './assets/images/favicon.png',
  },
  plugins: [
    [
      'expo-router',
      {
        headers: {
          'Cross-Origin-Embedder-Policy': 'credentialless',
          'Cross-Origin-Opener-Policy': 'same-origin',
        },
      },
    ],
    [
      'expo-splash-screen',
      {
        backgroundColor: '#208AEF',
        image: './assets/images/splash-icon.png',
        imageWidth: 76,
      },
    ],
    'expo-sqlite',
    'expo-secure-store',
    'react-native-libsodium',
    'expo-web-browser',
    'expo-apple-authentication',
    ...(googleIosUrlScheme
      ? [['react-native-nitro-google-signin', { iosUrlScheme: googleIosUrlScheme }] as [string, object]]
      : []),
    // EAS Observe. Collection starts as granted; Observe.setConsent() turns it
    // off at runtime (to be exposed in Settings).
    ['expo-observe', { consent: 'granted' }],
    // Only the dev build answers the exp+mirel:// scheme Expo CLI prints in QR codes.
    ['expo-dev-client', { addGeneratedScheme: IS_DEV }],
  ],
  experiments: {
    typedRoutes: true,
    reactCompiler: true,
  },
  extra: {
    eas: {
      projectId: 'd56b243b-7d73-49ca-bc04-eb1234c9fa61',
    },
  },
  owner: 'mirel-app',
};

export default config;
