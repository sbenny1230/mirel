import { normalizeRecoveryCode, type Sodium } from '../crypto';

/** The recovery code as shown to people: 8 groups of 4 characters. */
export const recoveryCodeGroups = (recoveryCode: string): string[] => recoveryCode.split('-');

/** Two different group positions (0-based, in order) to ask the user to type back. */
export function pickGroupsToConfirm(sodium: Sodium, groupCount: number): [number, number] {
  const draw = () => (sodium.randombytes_buf(1)[0] ?? 0) % groupCount;
  const first = draw();
  let second = draw();
  while (second === first) second = draw();
  return first < second ? [first, second] : [second, first];
}

/** Compares a typed group as forgivingly as `parseRecoveryCode` reads a whole code. */
export const groupMatches = (typed: string, group: string | undefined): boolean =>
  group !== undefined && normalizeRecoveryCode(typed) === normalizeRecoveryCode(group);
