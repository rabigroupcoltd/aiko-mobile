// Web build: a PWA updates itself on reload, so there is no store update to offer.
export interface PlayUpdateInfo {
  updateAvailable: boolean;
  updateInProgress: boolean;
  immediateAllowed: boolean;
  storeVersion: string | null;
  priority: number;
}

export const REQUIRED_PRIORITY = 4;

export type UpdateAction =
  | { kind: 'none' }
  | { kind: 'offer'; storeVersion: string }
  | { kind: 'resume' }
  | { kind: 'require' };

export const OFFER_AGAIN_AFTER_MS = 24 * 60 * 60 * 1000;

export function decideUpdate(_play: PlayUpdateInfo | null): UpdateAction {
  return { kind: 'none' };
}

export async function checkPlay(): Promise<PlayUpdateInfo | null> {
  return null;
}

export async function startPlayUpdate(): Promise<boolean> {
  return false;
}

export async function openStore(): Promise<void> {}

export async function offeredRecently(_storeVersion: string): Promise<boolean> {
  return true;
}

export async function rememberOffer(_storeVersion: string): Promise<void> {}
