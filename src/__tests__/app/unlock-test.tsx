import { act, screen, userEvent } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Text } from 'react-native';

import RecoverScreen from '@/app/recover';
import UnlockScreen from '@/app/unlock';
import { useVaultState } from '@/hooks/use-vault';
import { PassphraseSavedError } from '@/lib/vault';

import { createFakeBackend, createTestVault } from '../../../test/fake-vault';
import { renderWithVault } from '../../../test/render-with-vault';

jest.mock('@/lib/supabase', () => ({ supabase: { auth: {} } }));
jest.mock('expo-sqlite/localStorage/install', () => ({}));
jest.mock('expo-router', () => ({
  ...jest.requireActual<object>('expo-router'),
  router: { push: jest.fn(), replace: jest.fn() },
}));

const PHRASE = 'correct horse battery';

/** Both screens are only reachable while the vault is locked, as in the root layout. */
function Guarded({ screen: Screen }: Readonly<{ screen: () => React.JSX.Element }>) {
  const { status } = useVaultState();
  return status === 'locked' ? <Screen /> : <Text>{status}</Text>;
}

/** A second device for someone who already set up a vault. */
async function renderLocked(Screen: () => React.JSX.Element) {
  const backend = createFakeBackend();
  const first = createTestVault(backend).controller;
  await first.start();
  const draft = await first.create(PHRASE);
  await first.finishCreate(draft);
  const { controller } = createTestVault(backend);
  await renderWithVault(<Guarded screen={Screen} />, controller);
  await screen.findByRole('header');
  return { backend, controller, recoveryCode: draft.recoveryCode, user: userEvent.setup() };
}

describe('UnlockScreen', () => {
  it('unlocks with the passphrase', async () => {
    const { user } = await renderLocked(UnlockScreen);
    await user.type(screen.getByLabelText('Passphrase'), PHRASE);
    await user.press(screen.getByRole('button', { name: 'Unlock' }));
    expect(await screen.findByText('unlocked')).toBeOnTheScreen();
  });

  it('shows an inline error for a wrong passphrase, and does nothing when empty', async () => {
    const { user } = await renderLocked(UnlockScreen);
    await user.press(screen.getByRole('button', { name: 'Unlock' }));
    expect(screen.queryByRole('alert')).not.toBeOnTheScreen();

    await user.type(screen.getByLabelText('Passphrase'), 'wrong passphrase');
    await user.press(screen.getByRole('button', { name: 'Unlock' }));
    expect(await screen.findByRole('alert')).toHaveTextContent("That passphrase isn't right. Try again.");
  });

  it('does not blame the passphrase for a connection problem', async () => {
    const { user, backend } = await renderLocked(UnlockScreen);
    backend.createSpace.mockRejectedValueOnce(new Error('offline'));
    await user.type(screen.getByLabelText('Passphrase'), PHRASE);
    await user.press(screen.getByRole('button', { name: 'Unlock' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Check your connection/);
  });

  it('offers recovery', async () => {
    const { user } = await renderLocked(UnlockScreen);
    await user.press(screen.getByRole('button', { name: 'Forgot passphrase?' }));
    expect(jest.mocked(router.push)).toHaveBeenCalledWith('/recover');
  });

  it('explains when setup found a vault from another device', async () => {
    const backend = createFakeBackend();
    const late = createTestVault(backend).controller;
    await renderWithVault(<Guarded screen={UnlockScreen} />, late);
    await screen.findByText('none');
    const draft = await late.create('some other passphrase');

    const first = createTestVault(backend).controller;
    await first.start();
    await first.finishCreate(await first.create(PHRASE));
    await act(() => late.finishCreate(draft));

    expect(await screen.findByText(/already set up a vault on another device/)).toBeOnTheScreen();
  });
});

describe('RecoverScreen', () => {
  it('rejects a wrong code', async () => {
    const { user } = await renderLocked(RecoverScreen);
    await user.type(screen.getByLabelText('Recovery code'), 'nope');
    await user.press(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/That recovery code isn't right/);
  });

  it('sets a new passphrase with the right code, and unlocks', async () => {
    const { user, backend, recoveryCode } = await renderLocked(RecoverScreen);
    await user.type(screen.getByLabelText('Recovery code'), recoveryCode.toLowerCase());
    await user.press(screen.getByRole('button', { name: 'Continue' }));
    await screen.findByRole('header', { name: 'Choose a new passphrase' });
    await user.type(screen.getByLabelText('Passphrase'), 'my new passphrase');
    await user.type(screen.getByLabelText('Confirm passphrase'), 'my new passphrase');
    await user.press(screen.getByRole('button', { name: 'Save and unlock' }));
    expect(await screen.findByText('unlocked')).toBeOnTheScreen();
    expect(backend.updateBundle).toHaveBeenCalledTimes(1);
  });

  it('goes to unlock when the new passphrase is saved but the vault could not open', async () => {
    const { user, controller, recoveryCode } = await renderLocked(RecoverScreen);
    await user.type(screen.getByLabelText('Recovery code'), recoveryCode);
    await user.press(screen.getByRole('button', { name: 'Continue' }));
    await screen.findByRole('header', { name: 'Choose a new passphrase' });
    await user.type(screen.getByLabelText('Passphrase'), 'my new passphrase');
    await user.type(screen.getByLabelText('Confirm passphrase'), 'my new passphrase');

    jest.mocked(router.replace).mockClear();
    const recover = jest.spyOn(controller, 'recover').mockRejectedValueOnce(new Error('offline'));
    await user.press(screen.getByRole('button', { name: 'Save and unlock' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Couldn't save your new passphrase/);
    expect(router.replace).not.toHaveBeenCalled();

    recover.mockRejectedValueOnce(new PassphraseSavedError());
    await user.press(screen.getByRole('button', { name: 'Save and unlock' }));
    expect(jest.mocked(router.replace)).toHaveBeenCalledWith('/unlock');
  });

  it('says so when the check itself fails, and goes back', async () => {
    const { user, controller } = await renderLocked(RecoverScreen);
    jest.spyOn(controller, 'checkRecoveryCode').mockRejectedValueOnce(new Error('x'));
    await user.press(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Couldn't check the code/);
    await user.press(screen.getByRole('button', { name: 'Back' }));
    expect(jest.mocked(router.replace)).toHaveBeenCalledWith('/unlock');
  });
});
