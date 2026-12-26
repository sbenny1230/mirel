import { saveRecoveryCode } from '../save-recovery-code.web';

describe('saving the recovery code on web', () => {
  it('downloads a text file and releases it', async () => {
    const link = { href: '', download: '', click: jest.fn() };
    const createObjectURL = jest.fn((_blob: Blob) => 'blob:1');
    const revokeObjectURL = jest.fn();
    jest.spyOn(globalThis, 'URL', 'get').mockReturnValue({ createObjectURL, revokeObjectURL } as unknown as typeof URL);
    Object.defineProperty(globalThis, 'document', { value: { createElement: () => link }, configurable: true });
    jest.useFakeTimers();
    try {
      await saveRecoveryCode('A0B1-CDEF');
      expect(revokeObjectURL).not.toHaveBeenCalled();
      jest.runAllTimers();
    } finally {
      Reflect.deleteProperty(globalThis, 'document');
      jest.useRealTimers();
      jest.restoreAllMocks();
    }
    expect(link).toMatchObject({ href: 'blob:1', download: 'mirel-recovery-code.txt' });
    expect(link.click).toHaveBeenCalled();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:1');
  });
});
