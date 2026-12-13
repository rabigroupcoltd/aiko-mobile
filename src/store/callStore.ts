import { create } from 'zustand';

import type { Call, CallEndReason, CallParty, CallPeerHint } from '@/modules/calls/callsTypes';

/**
 * - outgoing: we placed the call and the other phone is ringing
 * - incoming: our phone is ringing
 * - connecting: answered, joining the audio room
 * - active: talking
 * - ended: over; the call screen shows why for a moment, then closes
 */
export type CallPhase = 'idle' | 'outgoing' | 'incoming' | 'connecting' | 'active' | 'ended';

interface CallState {
  phase: CallPhase;
  call: Call | null;
  /** The other person, from the server or, before it answers, from the button pressed. */
  peer: CallParty | (CallPeerHint & { id?: string }) | null;
  direction: 'outgoing' | 'incoming' | null;
  muted: boolean;
  speaker: boolean;
  /** When both people were connected, for the call timer. */
  connectedAt: number | null;
  /** Why the call ended, in words for the call screen. */
  endedMessage: string | null;

  set: (patch: Partial<Omit<CallState, 'set' | 'reset'>>) => void;
  reset: () => void;
}

const INITIAL = {
  phase: 'idle' as CallPhase,
  call: null,
  peer: null,
  direction: null,
  muted: false,
  speaker: false,
  connectedAt: null,
  endedMessage: null,
};

export const useCallStore = create<CallState>()((set) => ({
  ...INITIAL,
  set: (patch) => set(patch),
  reset: () => set(INITIAL),
}));

export const isCallLive = (phase: CallPhase) => phase !== 'idle' && phase !== 'ended';

export function endedMessageFor(reason: CallEndReason | null | undefined, outgoing: boolean): string {
  switch (reason) {
    case 'MISSED':
      return outgoing ? 'No answer' : 'Missed call';
    case 'DECLINED':
      return outgoing ? 'Call declined' : 'Call declined';
    case 'CANCELLED':
      return outgoing ? 'Call cancelled' : 'Caller hung up';
    case 'REPLACED':
      return 'Call ended';
    default:
      return 'Call ended';
  }
}
