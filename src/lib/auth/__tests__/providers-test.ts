import { availableProviders, missingConfigWarnings, readAuthConfig, toAuthConfig } from '../providers';

const both = {
  googleWebClientId: 'web.apps.googleusercontent.com',
  googleIosClientId: 'ios.apps.googleusercontent.com',
};

describe('availableProviders', () => {
  it('shows Apple and Google on web, which need no client IDs in the app', () => {
    expect(availableProviders('web', {}, false)).toEqual(['apple', 'google']);
  });

  it('shows Apple then Google on iOS when Apple is available and both IDs are set', () => {
    expect(availableProviders('ios', both, true)).toEqual(['apple', 'google']);
  });

  it('hides Apple on iOS devices that do not support it', () => {
    expect(availableProviders('ios', both, false)).toEqual(['google']);
  });

  it('hides Google on iOS unless both the web and iOS client IDs are set', () => {
    expect(availableProviders('ios', { googleWebClientId: both.googleWebClientId }, true)).toEqual(['apple']);
    expect(availableProviders('ios', { googleIosClientId: both.googleIosClientId }, true)).toEqual(['apple']);
  });

  it('shows only Google on Android, and only with the web client ID', () => {
    expect(availableProviders('android', both, true)).toEqual(['google']);
    expect(availableProviders('android', {}, true)).toEqual([]);
  });

  it('shows nothing on other platforms', () => {
    expect(availableProviders('windows', both, true)).toEqual([]);
  });
});

describe('missingConfigWarnings', () => {
  it('warns about each missing ID on iOS', () => {
    expect(missingConfigWarnings('ios', {})).toEqual([
      'Google sign-in is hidden: EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID is not set.',
      'Google sign-in is hidden on iOS: EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID is not set.',
    ]);
  });

  it('only needs the web client ID on Android', () => {
    expect(missingConfigWarnings('android', {})).toHaveLength(1);
    expect(missingConfigWarnings('android', { googleWebClientId: 'x' })).toEqual([]);
  });

  it('has nothing to say on web or when everything is set', () => {
    expect(missingConfigWarnings('web', {})).toEqual([]);
    expect(missingConfigWarnings('ios', both)).toEqual([]);
  });
});

describe('toAuthConfig', () => {
  it('trims the client IDs', () => {
    expect(toAuthConfig(' web-id ', 'ios-id')).toEqual({ googleWebClientId: 'web-id', googleIosClientId: 'ios-id' });
  });

  it('treats unset or blank IDs as missing', () => {
    expect(toAuthConfig(undefined, '  ')).toEqual({ googleWebClientId: undefined, googleIosClientId: undefined });
  });
});

describe('readAuthConfig', () => {
  it('returns a config object (no IDs are set under Jest)', () => {
    expect(readAuthConfig()).toEqual({ googleWebClientId: undefined, googleIosClientId: undefined });
  });
});
