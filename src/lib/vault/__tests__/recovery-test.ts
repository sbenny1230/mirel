import { Share } from 'react-native';

import { getSodium, type Sodium } from '../../crypto';
import { groupMatches, pickGroupsToConfirm, recoveryCodeGroups } from '../recovery-check';
import { saveRecoveryCode } from '../save-recovery-code';

describe('recovery code check', () => {
  it('asks for two different groups, in order, from all of them', async () => {
    const sodium = await getSodium();
    const seen = new Set<number>();
    for (let i = 0; i < 300; i++) {
      const [first, second] = pickGroupsToConfirm(sodium, 8);
      expect(first).toBeLessThan(second);
      seen.add(first).add(second);
    }
    expect(seen).toEqual(new Set([0, 1, 2, 3, 4, 5, 6, 7]));
  });

  it('draws again when it gets the same group twice', () => {
    const draws = [5, 5, 2];
    const sodium = { randombytes_buf: () => new Uint8Array([draws.shift() ?? 0]) } as unknown as Sodium;
    expect(pickGroupsToConfirm(sodium, 8)).toEqual([2, 5]);
  });

  it('forgives case, spaces and look-alike letters', () => {
    const groups = recoveryCodeGroups('A0B1-CDEF');
    expect(groups).toEqual(['A0B1', 'CDEF']);
    expect(groupMatches(' aobl ', groups[0])).toBe(true);
    expect(groupMatches('CDEG', groups[1])).toBe(false);
    expect(groupMatches('', undefined)).toBe(false);
  });
});

describe('saving the recovery code', () => {
  it('opens the share sheet on phones', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    await saveRecoveryCode('A0B1-CDEF');
    expect(share.mock.lastCall?.[0]).toMatchObject({ message: 'Mirel recovery code: A0B1-CDEF' });
  });
});
