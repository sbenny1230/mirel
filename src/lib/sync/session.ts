import type { SyncEngine } from './engine';
import type { MemoryKeyRing } from './keyring';

export interface SyncStatus {
  /** False only when the device reports no connection or no internet. */
  online: boolean;
  syncing: boolean;
  /** Local changes the server hasn't acknowledged yet. */
  pendingCount: number;
  /** The last sync's error, cleared by the next successful sync. */
  lastError: unknown;
}

/** Device connectivity, e.g. from expo-network. */
export interface NetworkSource {
  isOnline(): Promise<boolean>;
  subscribe(listener: (online: boolean) => void): () => void;
}

/** Fires when the app returns to the foreground, e.g. from AppState. */
export interface ForegroundSource {
  subscribe(listener: () => void): () => void;
}

export interface SyncSessionOptions {
  engine: SyncEngine;
  keyring: MemoryKeyRing;
  network: NetworkSource;
  foreground: ForegroundSource;
  /** Makes and saves a new space, adds its key to the keyring and returns its id. */
  createSpace: () => Promise<string>;
  /** Runs before each sync, e.g. to load the keys of spaces the user has joined. */
  beforeSync?: () => Promise<void>;
  /** Delay after a local write before syncing, so bursts of edits go together. */
  debounceMs?: number;
}

export const DEFAULT_SYNC_DEBOUNCE_MS = 2000;

/**
 * Owns one unlocked SyncEngine for the app and decides when it syncs: after
 * start, when the app comes back to the foreground, shortly after local
 * writes, and when the network returns. Exposes a status snapshot for the UI.
 *
 * dispose() stops every trigger and wipes the space keys from memory; call it
 * when the vault locks.
 */
export class SyncSession {
  private status: SyncStatus = { online: true, syncing: false, pendingCount: 0, lastError: null };
  private readonly statusListeners = new Set<() => void>();
  private spaceIds: readonly string[];
  private readonly spaceListeners = new Set<() => void>();
  private readonly cleanups: (() => void)[] = [];
  private debounce: ReturnType<typeof setTimeout> | undefined;
  private disposed = false;

  constructor(private readonly opts: SyncSessionOptions) {
    this.spaceIds = opts.keyring.spaceIds();
  }

  get engine(): SyncEngine {
    return this.opts.engine;
  }

  async start(): Promise<void> {
    const { engine, network, foreground } = this.opts;
    await engine.init();
    if (this.isDisposed()) return;
    this.cleanups.push(
      engine.subscribe(() => void this.onLocalChange()),
      network.subscribe((online) => {
        this.onNetwork(online);
      }),
      foreground.subscribe(() => void this.sync()),
    );
    this.setStatus({ online: await network.isOnline() });
    await this.sync();
  }

  /** Push and pull now, unless offline. Never throws. */
  async sync(): Promise<void> {
    if (this.disposed) return;
    this.clearDebounce();
    if (!this.status.online) {
      await this.refreshPending();
      return;
    }
    this.setStatus({ syncing: true });
    let lastError: unknown = null;
    try {
      await this.opts.beforeSync?.();
      if (this.wipeIfDisposed()) return;
      this.refreshSpaces();
      const result = await this.opts.engine.sync();
      if (!result.ok) lastError = result.error ?? new Error('Sync failed');
    } catch (error) {
      lastError = error;
    }
    if (this.wipeIfDisposed()) return;
    this.setStatus({ syncing: false, lastError });
    await this.refreshPending();
  }

  getStatus(): SyncStatus {
    return this.status;
  }

  subscribeStatus(listener: () => void): () => void {
    this.statusListeners.add(listener);
    return () => this.statusListeners.delete(listener);
  }

  /** Every space the user can open. The same array until it changes. */
  getSpaceIds(): readonly string[] {
    return this.spaceIds;
  }

  subscribeSpaces(listener: () => void): () => void {
    this.spaceListeners.add(listener);
    return () => this.spaceListeners.delete(listener);
  }

  /** Makes a new space, ready to write to, and returns its id. */
  async createSpace(): Promise<string> {
    const id = await this.opts.createSpace();
    if (this.wipeIfDisposed()) throw new Error('The vault was locked');
    this.refreshSpaces();
    return id;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.clearDebounce();
    for (const cleanup of this.cleanups.splice(0)) cleanup();
    this.statusListeners.clear();
    this.spaceListeners.clear();
    this.opts.keyring.clear();
  }

  private isDisposed(): boolean {
    return this.disposed;
  }

  /**
   * dispose() may have run while we awaited, and an in-flight key refresh may
   * have added keys after it wiped the keyring. Wipe again; true if disposed.
   */
  private wipeIfDisposed(): boolean {
    if (!this.isDisposed()) return false;
    this.opts.keyring.clear();
    return true;
  }

  private refreshSpaces(): void {
    const next = this.opts.keyring.spaceIds();
    // The keyring only ever gains spaces until it's cleared.
    if (next.length === this.spaceIds.length) return;
    this.spaceIds = next;
    for (const listener of this.spaceListeners) listener();
  }

  // --- triggers ------------------------------------------------------------

  private async onLocalChange(): Promise<void> {
    const pending = await this.refreshPending();
    if (pending > 0 && this.status.online && !this.disposed) this.scheduleSync();
  }

  private onNetwork(online: boolean): void {
    const cameBack = online && !this.status.online;
    this.setStatus({ online });
    if (cameBack) void this.sync();
  }

  private scheduleSync(): void {
    this.clearDebounce();
    this.debounce = setTimeout(() => {
      this.debounce = undefined;
      void this.sync();
    }, this.opts.debounceMs ?? DEFAULT_SYNC_DEBOUNCE_MS);
  }

  private clearDebounce(): void {
    if (this.debounce !== undefined) clearTimeout(this.debounce);
    this.debounce = undefined;
  }

  // --- status --------------------------------------------------------------

  private async refreshPending(): Promise<number> {
    const pendingCount = await this.opts.engine.pendingCount();
    if (!this.disposed) this.setStatus({ pendingCount });
    return pendingCount;
  }

  /** Replaces the snapshot only when something changed (useSyncExternalStore needs that). */
  private setStatus(patch: Partial<SyncStatus>): void {
    if (this.disposed) return;
    const next = { ...this.status, ...patch };
    const keys = Object.keys(next) as (keyof SyncStatus)[];
    if (keys.every((k) => Object.is(next[k], this.status[k]))) return;
    this.status = next;
    for (const listener of this.statusListeners) listener();
  }
}
