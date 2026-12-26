/** Downloads the code as a text file. The browser makes the file itself; nothing is uploaded. */
export function saveRecoveryCode(recoveryCode: string): Promise<void> {
  const url = URL.createObjectURL(new Blob([`Mirel recovery code: ${recoveryCode}\n`], { type: 'text/plain' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'mirel-recovery-code.txt';
  link.click();
  // Not straight away: some browsers would cancel the download.
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 60_000);
  return Promise.resolve();
}
