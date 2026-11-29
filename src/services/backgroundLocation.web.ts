// Web build: browsers cannot track location in the background. This is a
// rider feature, and riders use the native app.
export const DRIVER_LOCATION_TASK = 'aiko-driver-location';

export async function hasBackgroundLocationPermission(): Promise<boolean> {
  return false;
}

export async function requestBackgroundLocationPermission(): Promise<boolean> {
  return false;
}

export async function isBackgroundLocationRunning(): Promise<boolean> {
  return false;
}

export async function startBackgroundLocation(_options: { prompt?: boolean } = {}): Promise<boolean> {
  return false;
}

export async function stopBackgroundLocation(): Promise<void> {}
