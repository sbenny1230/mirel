/** The synchronous subset of `localStorage` the sync layer uses. */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const DEVICE_ID_STORAGE_KEY = 'mirel/device-id';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * A stable id for this install, created on first run. It's the sync engine's
 * hybrid-logical-clock node id, so it must not change between launches. It is
 * not secret and identifies the device only to the device itself.
 */
export function getOrCreateDeviceId(storage: KeyValueStorage, generate: () => string): string {
  const existing = storage.getItem(DEVICE_ID_STORAGE_KEY);
  if (existing && UUID.test(existing)) return existing;
  const id = generate();
  if (!UUID.test(id)) throw new Error('Device id generator must return a UUID');
  storage.setItem(DEVICE_ID_STORAGE_KEY, id);
  return id;
}
