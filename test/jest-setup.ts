import type * as ExpoObserve from 'expo-observe';

// Observe.configure() calls into the native expo-app-metrics module, which
// jest-expo's automock doesn't fully provide. Everything else (ObserveRoot,
// ObserveErrorBoundary, the interactive marker) runs for real.
jest.mock('expo-observe', () => {
  const actual = jest.requireActual<typeof ExpoObserve>('expo-observe');
  const Observe = new Proxy(actual.Observe, {
    get: (target, prop, receiver): unknown => (prop === 'configure' ? jest.fn() : Reflect.get(target, prop, receiver)),
  });
  return { ...actual, Observe };
});

// Installs a native-SQLite-backed global localStorage, which doesn't exist
// under Jest. Every UI test loads it (through AppearanceProvider), so skip the
// install; tests that need storage give `globalThis.localStorage` a fake.
jest.mock('expo-sqlite/localStorage/install', () => ({}));
