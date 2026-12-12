// Web build: calls ring over the socket while the page is open. There is no
// notification shade, so no Answer/Decline buttons to handle outside the page.
import { receiveAccepted, receiveEnded, receiveIncoming } from '@/services/calls/callController';
import { useAuthStore } from '@/store/authStore';
import { useRideEvents } from './useRideSocket';

const CALL_CODES = ['CALL_INCOMING', 'CALL_ACCEPTED', 'CALL_ENDED'] as const;

export function useCallEvents(): void {
  const accessToken = useAuthStore((s) => s.accessToken);
  const userId = useAuthStore((s) => s.user?.id);

  useRideEvents(
    CALL_CODES,
    (data, code) => {
      const call = data.call;
      if (!call) return;
      if (code === 'CALL_INCOMING') void receiveIncoming(call);
      else if (code === 'CALL_ACCEPTED') receiveAccepted(call);
      else receiveEnded(call);
    },
    Boolean(accessToken && userId),
  );
}
