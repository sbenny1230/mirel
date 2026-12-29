import { screen, userEvent, waitFor } from '@testing-library/react-native';
import { setStringAsync } from 'expo-clipboard';
import { Share, Text } from 'react-native';

import CreateVaultScreen from '@/app/create-vault';
import { useVaultState } from '@/hooks/use-vault';

import { createTestVault } from '../../../test/fake-vault';
import { renderWithVault } from '../../../test/render-with-vault';

jest.mock('@/lib/supabase', () => ({ supabase: { auth: {} } }));
jest.mock('expo-sqlite/localStorage/install', () => ({}));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(() => Promise.resolve(true)) }));

const PHRASE = 'correct horse battery';

/** The screen is only reachable while there is no vault, as in the root layout. */
function Guarded() {
  const { status } = useVaultState();
  return status === 'none' ? <CreateVaultScreen /> : <Text>{status}</Text>;
}

async function renderScreen() {
  const vault = createTestVault();
  await renderWithVault(<Guarded />, vault.controller);
  await screen.findByRole('header', { name: 'Create your passphrase' });
  return { ...vault, user: userEvent.setup() };
}

type User = ReturnType<typeof userEvent.setup>;

async function submitPassphrase(user: User, passphrase: string, confirmation = passphrase) {
  await user.clear(screen.getByLabelText('Passphrase'));
  await user.type(screen.getByLabelText('Passphrase'), passphrase);
  await user.clear(screen.getByLabelText('Confirm passphrase'));
  await user.type(screen.getByLabelText('Confirm passphrase'), confirmation);
  await user.press(screen.getByRole('button', { name: 'Continue' }));
}

/** Gets to the recovery code and returns its groups, read as a screen reader would. */
async function reachRecoveryCode(user: User) {
  await submitPassphrase(user, PHRASE);
  await screen.findByRole('header', { name: 'Save your recovery code' });
  return screen.getAllByLabelText(/^Group \d: /).map((group) =>
    String(group.props.accessibilityLabel)
      .replace(/^Group \d: /, '')
      .replaceAll(' ', ''),
  );
}

async function typeGroups(user: User, groups: string[]) {
  for (const field of screen.getAllByLabelText(/^Group \d$/)) {
    const position = Number(String(field.props.accessibilityLabel).replace('Group ', ''));
    await user.clear(field);
    await user.type(field, groups[position - 1] ?? '');
  }
  await user.press(screen.getByRole('button', { name: 'Finish' }));
}

describe('CreateVaultScreen', () => {
  it('says plainly that there is no reset', async () => {
    await renderScreen();
    expect(screen.getByText(/There is no reset.*your data is gone for good/)).toBeOnTheScreen();
  });

  it('refuses a short passphrase or a mismatch', async () => {
    const { user } = await renderScreen();
    await submitPassphrase(user, 'short');
    expect(screen.getByRole('alert')).toHaveTextContent('Use at least 10 characters.');
    await submitPassphrase(user, 'aaaaaaaaaaaa');
    expect(screen.getByRole('alert')).toHaveTextContent(/too easy to guess/);
    await submitPassphrase(user, PHRASE, 'something else');
    expect(screen.getByRole('alert')).toHaveTextContent("The two passphrases don't match.");
  });

  it('hides the passphrase until asked', async () => {
    const { user } = await renderScreen();
    expect(screen.getByLabelText('Passphrase').props.secureTextEntry).toBe(true);
    await user.press(screen.getByRole('button', { name: 'Show passphrase' }));
    expect(screen.getByLabelText('Passphrase').props.secureTextEntry).toBe(false);
    expect(screen.getByRole('button', { name: 'Hide passphrase' })).toBeOnTheScreen();
  });

  it('shows that it is working, and an error if it fails', async () => {
    const { user, controller } = await renderScreen();
    let fail: ((error: Error) => void) | undefined;
    jest.spyOn(controller, 'create').mockReturnValueOnce(
      new Promise((_resolve, reject) => {
        fail = reject;
      }),
    );
    await submitPassphrase(user, PHRASE);
    expect(screen.getByLabelText('Securing your vault…')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Continue' })).toBeBusy();

    fail?.(new Error('out of memory'));
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't create your vault. Please try again.");
  });

  it('shows eight groups, and copies the code as sensitive', async () => {
    const { user } = await renderScreen();
    const groups = await reachRecoveryCode(user);
    expect(groups).toHaveLength(8);

    await user.press(screen.getByRole('button', { name: 'Copy code' }));
    expect(setStringAsync).toHaveBeenCalledWith(groups.join('-'), {
      android: { isSensitive: true },
      ios: { localOnly: true, expiresAt: expect.any(Date) as Date },
    });
    expect(await screen.findByRole('button', { name: 'Copied' })).toBeOnTheScreen();
  });

  it('shares the code, and says so when copying or sharing fails', async () => {
    const { user } = await renderScreen();
    await reachRecoveryCode(user);
    const share = jest.spyOn(Share, 'share').mockRejectedValueOnce(new Error('no share sheet'));
    await user.press(screen.getByRole('button', { name: 'Save or share code' }));
    expect(share).toHaveBeenCalled();
    expect(await screen.findByRole('alert')).toHaveTextContent(/Couldn't save the code/);

    jest.mocked(setStringAsync).mockRejectedValueOnce(new Error('denied'));
    await user.press(screen.getByRole('button', { name: 'Copy code' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Couldn't copy the code/);
  });

  it('saves the vault only after the right groups are typed back', async () => {
    const { user, backend } = await renderScreen();
    const groups = await reachRecoveryCode(user);
    await user.press(screen.getByRole('button', { name: "I've saved it" }));

    await typeGroups(user, Array<string>(8).fill('????'));
    expect(screen.getByRole('alert')).toHaveTextContent(/doesn't match your recovery code/);
    expect(backend.rows.bundle).toBeNull();

    await typeGroups(
      user,
      groups.map((group) => group.toLowerCase()),
    );
    expect(await screen.findByText('unlocked')).toBeOnTheScreen();
    expect(backend.rows.spaces).toHaveLength(1);
  });

  it('can show the code again', async () => {
    const { user } = await renderScreen();
    const groups = await reachRecoveryCode(user);
    await user.press(screen.getByRole('button', { name: "I've saved it" }));
    await user.press(screen.getByRole('button', { name: 'Show the code again' }));
    expect(screen.getByText(groups[0] ?? 'missing')).toBeOnTheScreen();
  });

  it('lets people retry when saving fails', async () => {
    const { user, backend } = await renderScreen();
    const groups = await reachRecoveryCode(user);
    await user.press(screen.getByRole('button', { name: "I've saved it" }));
    backend.createSpace.mockRejectedValueOnce(new Error('offline'));
    await typeGroups(user, groups);
    expect(await screen.findByRole('alert')).toHaveTextContent(/Check your connection/);

    await user.press(screen.getByRole('button', { name: 'Finish' }));
    await waitFor(() => {
      expect(screen.getByText('unlocked')).toBeOnTheScreen();
    });
  });
});
