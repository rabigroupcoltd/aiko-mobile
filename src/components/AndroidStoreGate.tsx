import type { ReactNode } from 'react';

/** The native app is the Play Store app already: nothing to gate. See AndroidStoreGate.web.tsx. */
export function AndroidStoreGate({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
