import { Share } from 'react-native';

/** Opens the system share sheet, so people can save the code to a password manager, notes or print it. */
export async function saveRecoveryCode(recoveryCode: string): Promise<void> {
  await Share.share({ title: 'Mirel recovery code', message: `Mirel recovery code: ${recoveryCode}` });
}
