jest.mock('../../codegen/modules/NativeHyperswitchModule', () => ({
  __esModule: true,
  default: {
    updateIntentInit: jest.fn(() => Promise.resolve('{"status":"succeeded"}')),
    updateIntentComplete: jest.fn(() =>
      Promise.resolve('{"status":"succeeded"}')
    ),
  },
}));

import NativeHyperswitchModule from '../../codegen/modules/NativeHyperswitchModule';
import { bindUpdateIntent } from '../binders';

const native = NativeHyperswitchModule as unknown as {
  updateIntentInit: jest.Mock;
  updateIntentComplete: jest.Mock;
};

const updateIntent = bindUpdateIntent({
  hyperswitchConfig: { publishableKey: 'pk_snd_test' },
  paymentSessionConfig: { sdkAuthorization: 'auth_old' },
});

beforeEach(() => jest.clearAllMocks());

describe('updateIntent', () => {
  it('completes the update with the new authorization', async () => {
    await updateIntent(async () => ({ sdkAuthorization: 'auth_new' }));
    expect(native.updateIntentInit).toHaveBeenCalledWith('auth_old');
    expect(native.updateIntentComplete).toHaveBeenCalledWith(
      'auth_old',
      'auth_new'
    );
  });

  it.each([
    ['rejects', () => Promise.reject(new Error('backend down'))],
    [
      'throws',
      () => {
        throw new Error('sync');
      },
    ],
    ['returns null', async () => null],
    ['returns no authorization', async () => ({}) as never],
  ])('cancels, and resolves, when the resolver %s', async (_, resolver) => {
    await expect(updateIntent(resolver as never)).resolves.toBeUndefined();
    expect(native.updateIntentComplete).toHaveBeenCalledWith('auth_old', '');
  });

  it.each([
    ['a payment is in progress', 'PAYMENT_IN_PROGRESS'],
    ['another update is running', 'ALREADY_IN_PROGRESS'],
    ['the session was closed', 'SESSION_CLOSED'],
  ])('does not ask the resolver for an intent when %s', async (_, code) => {
    native.updateIntentInit.mockResolvedValueOnce(
      JSON.stringify({ status: 'failed', code, message: code })
    );
    const resolver = jest.fn(async () => ({ sdkAuthorization: 'auth_new' }));
    await expect(updateIntent(resolver)).resolves.toBeUndefined();
    expect(resolver).not.toHaveBeenCalled();
    expect(native.updateIntentComplete).not.toHaveBeenCalled();
  });

  it('asks the resolver when no session is on screen yet', async () => {
    native.updateIntentInit.mockResolvedValueOnce(
      JSON.stringify({ status: 'succeeded', code: 'NO_SESSION' })
    );
    await updateIntent(async () => ({ sdkAuthorization: 'auth_new' }));
    expect(native.updateIntentComplete).toHaveBeenCalledWith(
      'auth_old',
      'auth_new'
    );
  });

  it('does not ask the resolver when init cannot reach native', async () => {
    native.updateIntentInit.mockRejectedValueOnce(new Error('init'));
    const resolver = jest.fn(async () => ({ sdkAuthorization: 'auth_new' }));
    await expect(updateIntent(resolver)).resolves.toBeUndefined();
    expect(resolver).not.toHaveBeenCalled();
  });

  it('resolves when the native calls fail', async () => {
    native.updateIntentInit.mockRejectedValueOnce(new Error('init'));
    native.updateIntentComplete.mockRejectedValueOnce(new Error('complete'));
    await expect(
      updateIntent(async () => ({ sdkAuthorization: 'auth_new' }))
    ).resolves.toBeUndefined();
  });
});
