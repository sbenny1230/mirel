// Property-based tests: fast-check generates hundreds of inputs per property,
// including edge cases (empty, max-length, unusual code points) that
// hand-picked examples miss.
import * as fc from 'fast-check';

import {
  decryptBytes,
  DecryptionError,
  encryptBytes,
  formatRecoveryCode,
  fromBase64,
  generateSpaceKey,
  getSodium,
  parseRecoveryCode,
  toBase64,
  utf8Decode,
  utf8Encode,
  type Sodium,
} from '..';

let sodium: Sodium;
beforeAll(async () => {
  sodium = await getSodium();
});

const bytes = fc.uint8Array({ maxLength: 512 });
const context = fc.string({ minLength: 1, maxLength: 40 });

describe('encoding properties', () => {
  it('round-trips any well-formed string through utf8', () => {
    fc.assert(
      fc.property(fc.string({ unit: 'binary' }), (text) => {
        expect(utf8Decode(utf8Encode(text))).toBe(text);
        expect(Array.from(utf8Encode(text))).toEqual(Array.from(Buffer.from(text, 'utf8')));
      }),
    );
  });

  it('matches Node base64 and round-trips any bytes', () => {
    fc.assert(
      fc.property(bytes, (input) => {
        const encoded = toBase64(input);
        expect(encoded).toBe(Buffer.from(input).toString('base64'));
        expect(Array.from(fromBase64(encoded))).toEqual(Array.from(input));
      }),
    );
  });
});

describe('recovery code properties', () => {
  const codeBytes = fc.uint8Array({ minLength: 20, maxLength: 20 });

  it('parses back to the same bytes, however the user types it', () => {
    fc.assert(
      fc.property(codeBytes, fc.boolean(), fc.boolean(), (input, lower, spaces) => {
        let code = formatRecoveryCode(input);
        expect(code).toMatch(/^([0-9A-HJKMNP-TV-Z]{4}-){7}[0-9A-HJKMNP-TV-Z]{4}$/);
        if (lower) code = code.toLowerCase();
        if (spaces) code = code.replaceAll('-', ' ');
        expect(Array.from(parseRecoveryCode(code) ?? [])).toEqual(Array.from(input));
      }),
    );
  });
});

describe('AEAD properties', () => {
  it('decrypts what it encrypted, for any plaintext and context', () => {
    fc.assert(
      fc.property(bytes, context, (plaintext, ctx) => {
        const key = generateSpaceKey(sodium);
        const sealed = encryptBytes(sodium, key, plaintext, ctx);
        expect(Array.from(decryptBytes(sodium, key, sealed, ctx))).toEqual(Array.from(plaintext));
      }),
    );
  });

  it('rejects ciphertext opened under a different context', () => {
    fc.assert(
      fc.property(bytes, context, context, (plaintext, ctxA, ctxB) => {
        fc.pre(ctxA !== ctxB);
        const key = generateSpaceKey(sodium);
        const sealed = encryptBytes(sodium, key, plaintext, ctxA);
        expect(() => decryptBytes(sodium, key, sealed, ctxB)).toThrow(DecryptionError);
      }),
    );
  });

  it('rejects ciphertext with any single bit flipped', () => {
    fc.assert(
      fc.property(bytes, context, fc.nat(), fc.integer({ min: 0, max: 7 }), (plaintext, ctx, at, bit) => {
        const key = generateSpaceKey(sodium);
        const sealed = encryptBytes(sodium, key, plaintext, ctx);
        const [prefix, body] = sealed.split('.') as [string, string];
        const raw = fromBase64(body);
        const index = at % raw.length;
        raw[index] = (raw[index] ?? 0) ^ (1 << bit);
        expect(() => decryptBytes(sodium, key, `${prefix}.${toBase64(raw)}`, ctx)).toThrow(DecryptionError);
      }),
    );
  });
});
