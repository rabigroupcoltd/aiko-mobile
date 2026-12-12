import {
  ConnectionState,
  Room,
  RoomEvent,
  Track,
  type RemoteTrack,
} from 'livekit-client';

import type { CallConnection } from '@/modules/calls/callsTypes';
import { createLogger } from '@/utils/logger';
import {
  attachRemoteAudio,
  setSpeaker,
  setupCallRuntime,
  startCallAudio,
  stopCallAudio,
} from './callAudio';

const log = createLogger('call:room');

export interface SessionEvents {
  /** The other person joined the room — both sides can hear each other. */
  onPeerJoined: () => void;
  /** The other person left the room, or dropped and did not come back. */
  onPeerLeft: () => void;
  /** We lost the room for good (network gone past LiveKit's own retries). */
  onDisconnected: () => void;
  onReconnecting?: () => void;
  onReconnected?: () => void;
}

let room: Room | null = null;
let detachers: (() => void)[] = [];

/** Joins the call's audio room and opens the microphone. */
export async function joinCallRoom(connection: CallConnection, events: SessionEvents): Promise<void> {
  await leaveCallRoom();

  setupCallRuntime();
  await startCallAudio();

  const next = new Room({
    adaptiveStream: false,
    dynacast: false,
    audioCaptureDefaults: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
  });
  room = next;

  next
    .on(RoomEvent.ParticipantConnected, () => events.onPeerJoined())
    .on(RoomEvent.ParticipantDisconnected, () => {
      if (next.remoteParticipants.size === 0) events.onPeerLeft();
    })
    .on(RoomEvent.TrackSubscribed, (track: RemoteTrack) => {
      if (track.kind === Track.Kind.Audio) detachers.push(attachRemoteAudio(track));
    })
    .on(RoomEvent.Reconnecting, () => events.onReconnecting?.())
    .on(RoomEvent.Reconnected, () => events.onReconnected?.())
    .on(RoomEvent.Disconnected, (reason) => {
      if (room !== next) return; // we left on purpose
      log.info('Room disconnected', reason);
      events.onDisconnected();
    });

  await next.connect(connection.url, connection.token, { autoSubscribe: true });
  if (room !== next) {
    // Hung up while we were still connecting.
    await next.disconnect();
    return;
  }

  await next.localParticipant.setMicrophoneEnabled(true);
  // Browsers may hold back audio that did not start from a tap; the Answer/Call tap usually counts.
  if (!next.canPlaybackAudio) await next.startAudio().catch(() => {});
  if (next.remoteParticipants.size > 0) events.onPeerJoined();
}

export async function setMuted(muted: boolean): Promise<void> {
  if (!room || room.state !== ConnectionState.Connected) return;
  try {
    await room.localParticipant.setMicrophoneEnabled(!muted);
  } catch (error) {
    log.warn('Could not change the microphone', error);
  }
}

export { setSpeaker };

export async function leaveCallRoom(): Promise<void> {
  const current = room;
  room = null;

  detachers.forEach((detach) => detach());
  detachers = [];

  if (current) {
    try {
      await current.disconnect();
    } catch (error) {
      log.warn('Could not leave the room cleanly', error);
    }
    await stopCallAudio();
  }
}
