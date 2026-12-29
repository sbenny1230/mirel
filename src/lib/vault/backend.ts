import type { SupabaseClient } from '@supabase/supabase-js';

import type { VaultBundle } from '../crypto';
import { isVaultBundle } from './bundle';

/** Server storage for the vault. Everything sent is ciphertext, public keys or ids. */
export interface VaultBackend {
  /** Null only when the server positively has no vault for this user. */
  fetchBundle(): Promise<VaultBundle | null>;
  /** Never overwrites: resolves false if the user already has a vault. */
  insertBundle(bundle: VaultBundle): Promise<boolean>;
  updateBundle(bundle: VaultBundle): Promise<void>;
  /** Safe to repeat: succeeds if this user already has this space. */
  createSpace(spaceId: string, sealedSpaceKey: string): Promise<void>;
}

const UNIQUE_VIOLATION = '23505';

export function createSupabaseVaultBackend(client: SupabaseClient, userId: string): VaultBackend {
  return {
    async fetchBundle() {
      const { data, error } = await client
        .from('user_keys')
        .select('bundle')
        .eq('user_id', userId)
        .maybeSingle<{ bundle: unknown }>();
      if (error) throw error;
      if (!data) return null;
      // Not "no vault": that would offer to create a second one.
      if (!isVaultBundle(data.bundle)) throw new Error('The stored vault is not in a format this app understands');
      return data.bundle;
    },

    async insertBundle(bundle) {
      const row = { user_id: userId, public_key: bundle.publicKey, bundle };
      const { error } = await client.from('user_keys').insert(row);
      if (error?.code === UNIQUE_VIOLATION) return false;
      if (error) throw error;
      return true;
    },

    async updateBundle(bundle) {
      const { data, error } = await client
        .from('user_keys')
        .update({ bundle, updated_at: new Date().toISOString() })
        .eq('user_id', userId)
        .select('user_id');
      if (error) throw error;
      if (data.length !== 1) throw new Error('There is no stored vault to update');
    },

    async createSpace(spaceId, sealedSpaceKey) {
      // The RPC makes the space for whoever the shared client is signed in as.
      // Another browser tab may have switched accounts.
      const { data } = await client.auth.getSession();
      if (data.session?.user.id !== userId) throw new Error('Signed in as someone else');

      const { error } = await client.rpc('create_space', { p_space_id: spaceId, p_sealed_key: sealedSpaceKey });
      if (error?.code === UNIQUE_VIOLATION) {
        // An earlier try worked but its reply was lost. Row security shows only our own spaces.
        const { data: mine, error: readError } = await client.from('spaces').select('id').eq('id', spaceId);
        if (readError) throw readError;
        if (mine.length === 1) return;
      }
      if (error) throw error;
    },
  };
}
