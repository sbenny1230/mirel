import type { Sodium } from '../../crypto';
import {
  FakeServer,
  generateSpaceKey,
  getSodium,
  TEST_SPACE,
  testDevice,
  type TestDevice,
} from '../testing/session-fixtures';

let sodium: Sodium;
let server: FakeServer;
let spaceKey: Uint8Array;

beforeAll(async () => {
  sodium = await getSodium();
});

beforeEach(() => {
  server = new FakeServer();
  spaceKey = generateSpaceKey(sodium);
});

afterEach(() => {
  jest.useRealTimers();
});

const DEBOUNCE = 2000;

async function started(opts: Parameters<typeof testDevice>[2] = {}): Promise<TestDevice> {
  const device = await testDevice(server, spaceKey, opts);
  await device.session.start();
  return device;
}

describe('SyncSession', () => {
  it('loads local data and syncs as soon as it starts', async () => {
    const device = await testDevice(server, spaceKey);
    const id = await device.engine.create(TEST_SPACE, 'person', { name: 'Ada' });

    await device.session.start();

    expect(device.engine.get(id)?.fields).toEqual({ name: 'Ada' });
    expect(server.records.has(id)).toBe(true);
    expect(device.session.getStatus()).toEqual({ online: true, syncing: false, pendingCount: 0, lastError: null });
  });

  it('syncs once, about two seconds after a burst of local writes', async () => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
    const device = await started();
    const pushesAfterStart = device.transport.pushCalls;

    await device.engine.create(TEST_SPACE, 'person', { name: 'Ada' });
    await jest.advanceTimersByTimeAsync(DEBOUNCE / 2);
    await device.engine.create(TEST_SPACE, 'person', { name: 'Grace' });
    await jest.advanceTimersByTimeAsync(DEBOUNCE - 1);

    expect(device.transport.pushCalls).toBe(pushesAfterStart);
    expect(device.session.getStatus().pendingCount).toBe(2);

    await jest.advanceTimersByTimeAsync(1);

    expect(device.transport.pushCalls).toBe(pushesAfterStart + 1);
    expect(server.records.size).toBe(2);
    expect(device.session.getStatus().pendingCount).toBe(0);
  });

  it('waits while offline and syncs when the network comes back', async () => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
    const device = await started();
    device.network.set(false);

    await device.engine.create(TEST_SPACE, 'person', { name: 'Ada' });
    await device.engine.create(TEST_SPACE, 'person', { name: 'Grace' });
    await jest.advanceTimersByTimeAsync(DEBOUNCE * 2);

    expect(server.records.size).toBe(0);
    expect(device.session.getStatus()).toMatchObject({ online: false, syncing: false, pendingCount: 2 });

    device.network.set(true);
    await jest.advanceTimersByTimeAsync(0);

    expect(server.records.size).toBe(2);
    expect(device.session.getStatus()).toMatchObject({ online: true, pendingCount: 0 });
  });

  it('only counts pending changes when asked to sync while offline', async () => {
    const device = await started();
    device.network.set(false);
    await device.engine.create(TEST_SPACE, 'person', { name: 'Ada' });
    const pushes = device.transport.pushCalls;

    await device.session.sync();

    expect(device.transport.pushCalls).toBe(pushes);
    expect(device.session.getStatus().pendingCount).toBe(1);
  });

  it('ignores network events that are not a reconnect', async () => {
    const device = await started();
    const pushes = device.transport.pushCalls;
    const listener = jest.fn();
    device.session.subscribeStatus(listener);

    device.network.set(true);

    expect(device.transport.pushCalls).toBe(pushes);
    expect(listener).not.toHaveBeenCalled();
  });

  it('pulls changes from other devices when the app returns to the foreground', async () => {
    const phone = await started({ name: 'phone' });
    const laptop = await started({ name: 'laptop' });
    const id = await laptop.engine.create(TEST_SPACE, 'person', { name: 'Ada' });
    await laptop.session.sync();

    phone.foreground.foreground();
    await new Promise((resolve) => setImmediate(resolve));

    expect(phone.engine.get(id)?.fields).toEqual({ name: 'Ada' });
  });

  it('reports a failed sync and clears the error after the next good one', async () => {
    const device = await started();
    await device.engine.create(TEST_SPACE, 'person', { name: 'Ada' });
    device.transport.online = false;

    await device.session.sync();

    expect(device.session.getStatus()).toMatchObject({ syncing: false, pendingCount: 1 });
    expect(device.session.getStatus().lastError).toBeInstanceOf(Error);

    device.transport.online = true;
    await device.session.sync();

    expect(device.session.getStatus()).toMatchObject({ pendingCount: 0, lastError: null });
  });

  it('reports an error from beforeSync without syncing', async () => {
    const failure = new Error('keys unavailable');
    const beforeSync = jest.fn<Promise<void>, []>().mockRejectedValue(failure);
    const device = await started({ beforeSync });

    expect(beforeSync).toHaveBeenCalled();
    expect(device.session.getStatus().lastError).toBe(failure);
  });

  it('shows syncing while a sync is running', async () => {
    const device = await started();
    const seen: boolean[] = [];
    device.session.subscribeStatus(() => seen.push(device.session.getStatus().syncing));

    await device.session.sync();

    expect(seen).toEqual([true, false]);
  });

  it('keeps the same status object when nothing changed', async () => {
    const device = await started();
    const before = device.session.getStatus();

    device.network.set(true);

    expect(device.session.getStatus()).toBe(before);
  });

  it('stops notifying a status listener after it unsubscribes', async () => {
    const device = await started();
    const listener = jest.fn();
    const unsubscribe = device.session.subscribeStatus(listener);
    unsubscribe();

    device.network.set(false);

    expect(listener).not.toHaveBeenCalled();
  });

  describe('dispose', () => {
    it('stops every trigger and wipes the space keys', async () => {
      jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
      const device = await started();
      await device.engine.create(TEST_SPACE, 'person', { name: 'Ada' });
      const key = device.keyring.key(TEST_SPACE, 1);
      const pushes = device.transport.pushCalls;
      const listener = jest.fn();
      device.session.subscribeStatus(listener);

      device.session.dispose();
      device.session.dispose();
      await jest.advanceTimersByTimeAsync(DEBOUNCE * 2);
      device.foreground.foreground();
      device.network.set(false);
      device.network.set(true);
      await device.session.sync();

      expect(device.transport.pushCalls).toBe(pushes);
      expect(device.network.listenerCount).toBe(0);
      expect(device.foreground.listenerCount).toBe(0);
      expect(device.keyring.spaceIds()).toEqual([]);
      expect(key?.every((byte) => byte === 0)).toBe(true);
      expect(listener).not.toHaveBeenCalled();
    });

    it('wipes keys that a key refresh adds after dispose', async () => {
      const late = generateSpaceKey(sodium);
      const holder: { device?: TestDevice } = {};
      const device = await started({
        beforeSync: () => {
          // The vault locks while the refresh is in flight, then the refresh lands.
          holder.device?.session.dispose();
          holder.device?.keyring.add('late', 1, late);
          return Promise.resolve();
        },
      });
      holder.device = device;
      const pulls = jest.spyOn(device.transport, 'pull');

      await device.session.sync();

      expect(device.keyring.spaceIds()).toEqual([]);
      expect(late.every((byte) => byte === 0)).toBe(true);
      expect(pulls).not.toHaveBeenCalled();
    });

    it('wipes keys again if disposed while the engine syncs', async () => {
      const device = await started();
      const late = generateSpaceKey(sodium);
      jest.spyOn(device.engine, 'sync').mockImplementationOnce(() => {
        device.session.dispose();
        device.keyring.add('late', 1, late);
        return Promise.resolve({ ok: true, pushed: 0, pulled: 0, conflictsMerged: 0 });
      });

      await device.session.sync();

      expect(device.keyring.spaceIds()).toEqual([]);
    });

    it('does not start triggers if disposed while loading', async () => {
      const device = await testDevice(server, spaceKey);
      const starting = device.session.start();
      device.session.dispose();
      await starting;

      expect(device.network.listenerCount).toBe(0);
      expect(server.records.size).toBe(0);
    });

    it('drops the result of a sync that finishes after dispose', async () => {
      const device = await started();
      await device.engine.create(TEST_SPACE, 'person', { name: 'Ada' });
      await new Promise((resolve) => setImmediate(resolve));
      const before = device.session.getStatus();

      const syncing = device.session.sync();
      device.session.dispose();
      await syncing;

      expect(device.session.getStatus()).toEqual({ ...before, syncing: true });
    });
  });
});
