jest.mock('../../codegen/modules/NativeWidgetHelperModule', () => ({
  __esModule: true,
  default: {
    confirmPayment: jest.fn((_tag: number, callback: (raw: string) => void) =>
      callback('{"status":"succeeded"}')
    ),
  },
}));

import NativeWidgetHelperModule from '../../codegen/modules/NativeWidgetHelperModule';
import {
  confirmPayment,
  getWidget,
  isWidgetMounted,
  registerWidget,
  unregisterWidget,
} from '../WidgetRegistry';

const native = NativeWidgetHelperModule as unknown as {
  confirmPayment: jest.Mock;
};

beforeEach(() => jest.clearAllMocks());
afterEach(() => unregisterWidget('card'));

describe('WidgetRegistry', () => {
  it('fails without calling native for a widget that is not mounted', async () => {
    const result = JSON.parse(await confirmPayment('card'));
    expect(result.status).toBe('failed');
    expect(result.message).toBe('Widget card not found or not mounted');
    expect(native.confirmPayment).not.toHaveBeenCalled();
  });

  it('answers as native did while a mounted widget has reported no surface tag', async () => {
    registerWidget('card', undefined);
    expect(isWidgetMounted('card')).toBe(true);
    expect(getWidget('card')).toBeUndefined();
    expect(JSON.parse(await confirmPayment('card'))).toEqual({
      status: 'failed',
      code: 'WIDGET_NOT_READY',
      message: 'Widget not ready',
    });
    expect(native.confirmPayment).not.toHaveBeenCalled();
  });

  it('names the widget to native by the surface tag its view reported', async () => {
    registerWidget('card', 41);
    await expect(confirmPayment('card')).resolves.toBe(
      '{"status":"succeeded"}'
    );
    expect(native.confirmPayment).toHaveBeenCalledWith(
      41,
      expect.any(Function)
    );
  });

  it('follows the widget to the tag of the surface it is recreated with', async () => {
    registerWidget('card', 41);
    registerWidget('card', 57);
    await confirmPayment('card');
    expect(native.confirmPayment).toHaveBeenCalledWith(
      57,
      expect.any(Function)
    );
  });
});
