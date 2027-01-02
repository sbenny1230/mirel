# Mirel security model

Mirel stores sensitive notes about other people. The goal: **the server (and
whoever operates it) can never read user content.** All encryption happens on
the device.

## What the server can and cannot see

| Server can see (plaintext)                                                         | Server cannot see (encrypted)                         |
| ---------------------------------------------------------------------------------- | ----------------------------------------------------- |
| Account email, user ids, and the name and photo Google or Apple include at sign-in | Names, photos, birthdays, notes, gift ideas, prices   |
| Space ids and who is a member of which space                                       | Record type (person / note / gift / occasion …)       |
| Record ids, sequence numbers, timestamps, deleted flag                             | Space names, tags, facts, anything typed into the app |
| Ciphertext sizes                                                                   | Passphrase, recovery code, master/private/space keys  |
| Reminder send dates, only for users who opt in to email                            |                                                       |

## Keys

```
passphrase ──Argon2id(64 MiB, 3 passes, random salt)──► wraps ─┐
recovery code (160-bit random) ──BLAKE2b──────────────► wraps ─┼─► master key (random)
                                                                │        │
                                                                │        ├─ encrypts ─► X25519 identity private key
                                                                │        └─ encrypts ─► personal space id + key
space key (random, per space + version) ──sealed box──► each member's identity public key
records ──XChaCha20-Poly1305(space key, AD = space/record/key-version)──► ciphertext
```

- Code: [`src/lib/crypto`](../src/lib/crypto). Primitives come from libsodium
  (`react-native-libsodium` on native, its wasm build on web and in tests).
- The **vault bundle** (`user_keys.bundle`) holds only ciphertext, the public
  key and KDF parameters. Argon2 parameters are stored per bundle so the cost
  can be raised later.
- **Associated data** binds each ciphertext to its slot, so the server can't
  swap ciphertexts between records, spaces, key versions or users without
  decryption failing. This is covered by tests.
- **Passphrase change** re-wraps the master key only. **Recovery** uses the
  recovery code. If a user loses both, their data is unrecoverable. That is
  the point, and onboarding must say so clearly.

## Vault on the device

- Code: [`src/lib/vault`](../src/lib/vault). The vault is locked on every
  cold launch. Once unlocked, its keys stay in memory until the app closes or
  the user signs out, and are then wiped.
- The device caches the vault bundle and the personal space's id, so
  unlocking works offline. Both are ciphertext or routing metadata.
- **An existing vault is never overwritten.** Creating one is an insert that
  fails if a vault exists, and a device that has a cached vault never offers
  to create another, whatever the server says. "Can't reach the server" is
  never treated as "no vault".
- The recovery code is shown once, during setup, and nothing is saved until
  the user types two of its groups back. On Android it is marked sensitive
  on the clipboard, and on Apple devices it isn't synced to other devices.
- **The server can't choose keys.** The personal "My people" space's id and
  key are made with the vault and stored in the bundle, encrypted with the
  master key. Unlocking also checks that the bundle's public key matches the
  private key, because that is the one part the server could change and
  sealed keys go to it.
- A bundle from the server replaces the copy on the device only after it has
  opened, and never if it has a different public key.

## Guest mode (temporary, while sign-in is off)

Sign-in is switched off for now (`SIGN_IN_REQUIRED` in `src/hooks/use-account.ts`).
Someone who isn't signed in uses Mirel as a guest on this device:

- They still create a passphrase and recovery code. Keys are never stored
  unencrypted, exactly as for an account.
- The vault bundle (ciphertext and a public key) is kept in on-device storage
  instead of the server (`createLocalVaultBackend`).
- They can make more spaces. Each space's key is sealed to their own public key
  and kept on the device next to the vault bundle; the opened key is never stored.
- Their records go into the same encrypted on-device database, but the sync
  session never goes online and has no server transport, so nothing is sent.
- A guest's data can't move to another device or to an account yet. Changes
  stay queued as pending, ready for that migration.

To require sign-in again, set `SIGN_IN_REQUIRED` to `true`.

## Sync

- Code: [`src/lib/sync`](../src/lib/sync), with the server side in
  [`supabase/migrations`](../supabase/migrations).
- Clients can only _read_ rows in spaces they belong to (RLS). All writes go
  through the `push_records` / `create_space` security-definer functions,
  which check membership and enforce optimistic concurrency.
- **Spaces:** a new space gets a fresh random key, sealed to the user's own
  public key before it is saved (`src/lib/sync/create-space.ts`). Its name is an
  encrypted `space-meta` record, so the server never sees it. "My people" is
  always shown under that name, whatever records it holds.
- Space keys are fetched again before each sync, so spaces the user has joined
  show up without a restart. See known gap 1.
- **Sharing** (`supabase/migrations/*_sharing_invites.sql`): an invite link
  only lets someone _ask_ to join. The owner approves on their device by
  sealing every space key version to the requester's public key, so a leaked
  link can't read anything. Invite tokens are 256-bit random, single-use,
  expire after 7 days, and the server stores only their SHA-256 hash. Only
  the owner can invite, approve, decline and remove members. Known gaps 1
  (sender authentication) and 2 (key rotation on removal) still apply.
- Conflicts are merged **on the device**, because the server can't read the
  data. A delete wins over a concurrent edit, and deleted rows keep no
  ciphertext.
- Data at rest on the device is the same E2EE ciphertext (SQLite), decrypted
  only into memory while the vault is unlocked.

## Telemetry (EAS Observe)

Release builds send performance metrics, unhandled JavaScript errors,
render errors caught by the root error boundary, and native crash reports
to EAS Observe (Expo). This data leaves the device **unencrypted**, so:

- **No user content, ever.** Error messages, event names and attributes
  must never include decrypted data, keys, passphrases, or anything the user
  typed. Throw errors with fixed messages and ids only. Never put a
  decrypted value into an error message, and catch errors that might echo
  plaintext (for example, `JSON.parse` on decrypted bytes) before they
  propagate. `openSpaceKey` and `SyncEngine.tryDecrypt` already do this.
- **Route params:** the Expo Router integration drops `code`, `token`,
  `token_hash`, `access_token`, `refresh_token` and `invite`, and the URL
  with them (`filteredParams` in `src/app/_layout.tsx`). Add any new secret
  route or query param there.
- **What Expo sees:** device model, OS, app version, route patterns, timing,
  error stacks, and the host of the slowest launch-time network request
  (the Supabase project host).
- **Consent:** collection is on by default (`consent: 'granted'` in
  `app.config.ts`). `Observe.setConsent('not-granted')` stops collection and
  deletes stored data. A user-facing switch is planned for Settings.
- Debug builds don't send anything.

## Security checks

Custom Semgrep rules in [`.semgrep/mirel-e2ee.yml`](../.semgrep/mirel-e2ee.yml)
turn the rules above into CI failures. They flag:

- **Logging secrets:** passing anything named like a key, passphrase,
  recovery code, secret or seed to `console.*` or a logger.
- **Direct Supabase writes:** `insert` / `update` / `upsert` and `rpc` calls
  outside the approved modules (`src/lib/sync/supabase-transport.ts`, and
  vault and space-key persistence under `src/lib/vault/` and
  `src/lib/spaces/`). Adding a file to that list needs a security review.
- **Weak randomness:** `Math.random()` anywhere in `src/lib/`.
- **Plaintext key storage:** key-like values written to `localStorage`,
  `expo-secure-store`, AsyncStorage or SQLite without going through
  `encryptBytes`, `encryptJson` or `sealSpaceKey`. This one is name-based, so
  it is a warning, but CI still fails on it.
- **Hardcoded crypto material:** string literals assigned to key-like names.

Each rule has tests in `.semgrep/tests/` (run with
`semgrep --test --config .semgrep/mirel-e2ee.yml .semgrep/tests/mirel-e2ee.ts`).
A justified exception uses `// nosemgrep: <rule-id> -- <reason>` on the line.

## Known gaps (to fix before the features that depend on them ship)

1. **Sender authentication for shared spaces.** Sealed boxes are anonymous.
   A malicious server could seal a key it controls to a user and present it
   as a new shared space. Before sharing ships: sign invites and space-key
   grants with an Ed25519 identity key, and show a safety number or
   fingerprint for out-of-band verification.
   Since the app loads space keys from the server (and caches the sealed
   copies on the device for offline use), the same gap applies to spaces the
   user already has: the server could add a newer key version for an existing
   space, and new writes would use it. The signed grants above must also
   cover key versions, and the client should refuse an unsigned version newer
   than any it has seen.
   Spaces found this way now also appear in the app's space switcher, under a
   name the server could choose. Someone who picks a planted space and adds
   people to it would be writing under a key the server holds.
2. **Removing a member** must rotate the space key (new version, re-encrypt
   or encrypt-on-next-write). The engine already re-encrypts under the
   current key version on every write.
3. **Metadata.** Record counts, sizes and edit timing are visible. Padding
   ciphertexts to size buckets would reduce what leaks through sizes.
4. **Web is the weakest platform.** Keys live in page memory, and any XSS
   would be fatal. Needs a strict Content Security Policy, no third-party
   scripts, and unlocking each session.
5. **Device key storage.** The plan is to keep the unlocked master key in
   `expo-secure-store` behind biometrics, so users don't re-type the
   passphrase on every launch. Not built yet.
6. **External review.** Get a professional review of this design before
   public launch.
