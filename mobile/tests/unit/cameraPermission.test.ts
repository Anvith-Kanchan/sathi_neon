import { canStartCamera, cameraPermissionMessage } from '../../src/core/cameraPermission';

describe('native camera permission contract', () => {
  it('never starts a camera session before explicit permission is granted', () => {
    expect(canStartCamera('unknown')).toBe(false);
    expect(canStartCamera('requesting')).toBe(false);
    expect(canStartCamera('denied')).toBe(false);
    expect(canStartCamera('blocked')).toBe(false);
    expect(canStartCamera('unavailable')).toBe(false);
    expect(canStartCamera('granted')).toBe(true);
  });

  it('preserves offline features after denial and explains settings recovery', () => {
    expect(cameraPermissionMessage('denied')).toMatch(/vocabulary and practice/i);
    expect(cameraPermissionMessage('blocked')).toMatch(/system settings/i);
    expect(cameraPermissionMessage('unknown')).toMatch(/only when you start/i);
  });
});
