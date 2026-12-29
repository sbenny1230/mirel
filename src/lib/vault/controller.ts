import {
  changePassphrase,
  createVault,
  DEFAULT_KDF_COST,
  lockVault,
  sealSpaceKey,
  unlockWithPassphrase,
  unlockWithRecoveryCode,
  WrongPassphraseError,
  type Sodium,
  type UnlockedVault,
  type VaultBundle,
} from '../crypto';
import type { KeyValueStorage } from '../sync/device-id';
import type { VaultBackend } from './backend';
import { isVaultBundle } from './bundle';

export type VaultState =
  /** Checking whether this user has a vault. */
  | { status: 'loading' }
  /** Couldn't check, and nothing is cached on this device. */
  | { status: 'unavailable' }
  | { status: 'none' }
  /** `foundExisting`: setup stopped because another device had already made a vault. */
  | { status: 'locked'; foundExisting?: boolean }
  /** `vault.personalSpace.id` is the private "My people" space. */
  | { status: 'unlocked'; vault: UnlockedVault };

/** The new passphrase was saved, but the vault couldn't be opened yet. Unlock with it. */
export class PassphraseSavedError extends Error {
  constructor() {
    super('The new passphrase is saved, but the vault is still locked');
    this.name = 'PassphraseSavedError';
  }
}

/** A new vault that isn't saved yet. Keep it in memory only. */
export interface VaultDraft {
  bundle: VaultBundle;
  recoveryCode: string;
  vault: UnlockedVault;
}

export interface VaultControllerOptions {
  userId: string;
  backend: VaultBackend;
  storage: KeyValueStorage;
  getSodium: () => Promise<Sodium>;
  /** Lets the "Securing your vault…" state paint before Argon2 blocks the UI thread. */
  beforeSlowWork?: () => Promise<void>;
  cost?: { opsLimit: number; memLimit: number };
}

const LOADING: VaultState = { status: 'loading' };

/**
 * One user's vault: whether it exists, and its keys while unlocked.
 *
 * Unlocked keys live in this object's state (memory) only. The device caches
 * just the bundle, which is ciphertext, so unlocking works offline.
 */
export class VaultController {
  private state: VaultState = LOADING;
  private bundle: VaultBundle | null = null;
  /** The vault being set up, so it can be wiped if setup is abandoned. */
  private draft: UnlockedVault | null = null;
  private readonly listeners = new Set<() => void>();
  /** Changes on start and dispose, so work begun before then can't touch the state after. */
  private run = 0;

  constructor(private readonly options: VaultControllerOptions) {}

  readonly getState = (): VaultState => this.state;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** Finds the vault: from the device cache at once, then refreshed from the server. */
  async start(): Promise<void> {
    const run = ++this.run;
    const cached = this.readCachedBundle();
    this.bundle = cached;
    this.setState(this.bundle ? { status: 'locked' } : LOADING);
    try {
      const remote = await this.options.backend.fetchBundle();
      // Skip if a new passphrase was saved meanwhile: this reply may be older.
      if (run !== this.run || this.bundle !== cached) return;
      if (remote) {
        // A different public key means a different vault, never an update to ours.
        if (cached && cached.publicKey !== remote.publicKey) return;
        // Not cached until it has opened, so a damaged copy can't replace the good one on this device.
        this.bundle = remote;
        if (this.state.status === 'loading') this.setState({ status: 'locked' });
      } else if (!cached) {
        this.setState({ status: 'none' });
      }
    } catch {
      if (run === this.run && !this.bundle) this.setState({ status: 'unavailable' });
    }
  }

  /** Forgets everything in memory and wipes the keys. */
  dispose(): void {
    this.run++;
    this.bundle = null;
    if (this.state.status === 'unlocked') lockVault(this.state.vault);
    this.dropDraft();
    this.setState(LOADING);
  }

  /** Makes a new vault in memory. Nothing is saved until `finishCreate`. */
  async create(passphrase: string): Promise<VaultDraft> {
    const run = this.run;
    const sodium = await this.prepare();
    if (run !== this.run) throw new Error('Signed out during setup');
    this.dropDraft();
    const draft = await createVault(sodium, this.options.userId, passphrase, this.cost);
    this.draft = draft.vault;
    return draft;
  }

  /**
   * Saves a new vault, creates the personal space and unlocks. Safe to call
   * again with the same draft after a failure: it picks up where it stopped.
   */
  async finishCreate({ bundle, vault }: VaultDraft): Promise<void> {
    const { backend } = this.options;
    const run = this.run;
    if (!(await backend.insertBundle(bundle))) {
      const existing = await backend.fetchBundle();
      if (existing?.publicKey !== bundle.publicKey) {
        // Another device got there first. Its vault wins; this draft was never used.
        if (!existing) throw new Error('The stored vault could not be read');
        lockVault(vault);
        if (run !== this.run) return;
        this.draft = null;
        this.bundle = existing;
        this.setState({ status: 'locked', foundExisting: true });
        return;
      }
    }
    if (run === this.run) this.saveBundle(bundle);
    await this.open(vault, run);
  }

  /** Throws `WrongPassphraseError` if the passphrase is wrong. */
  async unlock(passphrase: string): Promise<void> {
    const run = this.run;
    const sodium = await this.prepare();
    const vault = unlockWithPassphrase(sodium, this.options.userId, this.currentBundle(), passphrase);
    await this.openOrLock(vault, run);
  }

  /** Whether this is the vault's recovery code. Keeps no keys. */
  async checkRecoveryCode(recoveryCode: string): Promise<boolean> {
    const sodium = await this.options.getSodium();
    try {
      lockVault(unlockWithRecoveryCode(sodium, this.options.userId, this.currentBundle(), recoveryCode));
      return true;
    } catch (error) {
      if (error instanceof WrongPassphraseError) return false;
      throw error;
    }
  }

  /** Sets a new passphrase using the recovery code, then unlocks. Needs a connection. */
  async recover(recoveryCode: string, newPassphrase: string): Promise<void> {
    const { backend, userId } = this.options;
    const run = this.run;
    const sodium = await this.prepare();
    const bundle = this.currentBundle();
    const vault = unlockWithRecoveryCode(sodium, userId, bundle, recoveryCode);
    try {
      const updated = changePassphrase(sodium, userId, bundle, vault, newPassphrase, this.cost);
      await backend.updateBundle(updated);
      if (run === this.run) this.saveBundle(updated);
    } catch (error) {
      lockVault(vault);
      throw error;
    }
    try {
      await this.openOrLock(vault, run);
    } catch {
      throw new PassphraseSavedError();
    }
  }

  private get cost() {
    return this.options.cost ?? DEFAULT_KDF_COST;
  }

  private dropDraft(): void {
    if (this.draft) lockVault(this.draft);
    this.draft = null;
  }

  private async prepare(): Promise<Sodium> {
    const sodium = await this.options.getSodium();
    await this.options.beforeSlowWork?.();
    return sodium;
  }

  private currentBundle(): VaultBundle {
    if (!this.bundle) throw new Error('No vault is loaded');
    return this.bundle;
  }

  private async openOrLock(vault: UnlockedVault, run: number): Promise<void> {
    try {
      await this.open(vault, run);
    } catch (error) {
      lockVault(vault);
      throw error;
    }
  }

  private async open(vault: UnlockedVault, run: number): Promise<void> {
    await this.ensurePersonalSpace(vault);
    if (this.state.status === 'unlocked' && this.state.vault === vault) return;
    if (run !== this.run || this.state.status === 'unlocked') {
      // Signed out, or another unlock finished first.
      lockVault(vault);
      return;
    }
    this.draft = null;
    if (this.bundle) this.saveBundle(this.bundle);
    this.setState({ status: 'unlocked', vault });
  }

  /**
   * Registers the personal space with the server if that hasn't happened yet.
   * Its id and key come from the vault, never from the server. Remembering
   * that it's done lets later unlocks work offline.
   */
  private async ensurePersonalSpace({ personalSpace, publicKey }: UnlockedVault): Promise<void> {
    const { backend, getSodium, userId } = this.options;
    const slot = `mirel/personal-space-ready/${userId}`;
    if (this.readStored(slot) === personalSpace.id) return;
    const sealed = sealSpaceKey(await getSodium(), personalSpace.key, personalSpace.id, 1, publicKey);
    await backend.createSpace(personalSpace.id, sealed);
    this.store(slot, personalSpace.id);
  }

  private get cacheSlot() {
    return `mirel/vault-bundle/${this.options.userId}`;
  }

  private readCachedBundle(): VaultBundle | null {
    try {
      const parsed: unknown = JSON.parse(this.readStored(this.cacheSlot) ?? 'null');
      return isVaultBundle(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }

  private saveBundle(bundle: VaultBundle): void {
    this.bundle = bundle;
    this.store(this.cacheSlot, JSON.stringify(bundle));
  }

  private readStored(slot: string): string | null {
    return this.options.storage.getItem(slot);
  }

  /** Best effort: with storage full or blocked, only offline unlocking is lost. */
  private store(slot: string, value: string): void {
    try {
      this.options.storage.setItem(slot, value);
    } catch {
      // Works without it; the next unlock tries again.
    }
  }

  private setState(state: VaultState): void {
    this.state = state;
    for (const listener of this.listeners) listener();
  }
}
