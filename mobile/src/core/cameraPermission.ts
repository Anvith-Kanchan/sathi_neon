export type CameraPermission =
  | 'unknown' | 'requesting' | 'granted' | 'denied' | 'blocked' | 'unavailable';

export function canStartCamera(permission: CameraPermission): boolean {
  return permission === 'granted';
}

export function cameraPermissionMessage(permission: CameraPermission): string {
  switch (permission) {
    case 'granted': return 'Camera access is ready.';
    case 'denied': return 'Camera access was denied. You can continue exploring vocabulary and practice.';
    case 'blocked': return 'Camera access is blocked in system settings. Enable it to use live translation.';
    case 'unavailable': return 'No compatible camera is available on this device.';
    case 'requesting': return 'Waiting for camera permission.';
    default: return 'Camera access is requested only when you start translation.';
  }
}
