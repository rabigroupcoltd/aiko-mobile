import * as callsApi from '@/modules/calls/callsApi';
import type { Call, CallPeerHint } from '@/modules/calls/callsTypes';
import { closeCallScreen, openCallScreen } from '@/navigation/navigationRef';
import { endedMessageFor, isCallLive, useCallStore } from '@/store/callStore';
import { useAuthStore } from '@/store/authStore';
import { createLogger } from '@/utils/logger';
import { parseApiError } from '@/utils/parseApiError';
import showToast from '@/utils/toast';
import { requestMicrophone } from './callAudio';
import {
  clearIncomingCall,
  showIncomingCall,
  showMissedCall,
  startCallService,
  stopCallService,
} from './callNotifications';
import { joinCallRoom, leaveCallRoom, setMuted, setSpeaker } from './callSession';

const log = createLogger('call');

/** How long "Call ended" stays on screen before it closes. */
const ENDED_LINGER_MS = 1600;

/** If the other person drops out of an answered call and is not back by then, hang up. */
const PEER_GONE_GRACE_MS = 15_000;

const store = () => useCallStore.getState();
const myUserId = () => useAuthStore.getState().user?.id ?? null;

let peerGoneTimer: ReturnType<typeof setTimeout> | null = null;
/** The call being answered right now, so a second Answer press does nothing. */
let answeringId: string | null = null;
/** Answer pressed on the notification while the app was not on screen. */
let pendingAnswerId: string | null = null;

export function setPendingAnswer(callId: string): void {
  pendingAnswerId = callId;
}

/** Answers a call accepted from the notification, once the app is on screen. */
export async function answerPending(): Promise<boolean> {
  const id = pendingAnswerId;
  pendingAnswerId = null;
  if (!id) return false;
  await answer(id);
  return true;
}
let lingerTimer: ReturnType<typeof setTimeout> | null = null;

function clearTimers() {
  if (peerGoneTimer) clearTimeout(peerGoneTimer);
  if (lingerTimer) clearTimeout(lingerTimer);
  peerGoneTimer = null;
  lingerTimer = null;
}

const roomEvents = {
  onPeerJoined: () => {
    if (peerGoneTimer) clearTimeout(peerGoneTimer);
    peerGoneTimer = null;

    // Only the callee can join, and only by answering — so anyone in the room means talking.
    const { phase, connectedAt } = store();
    if (phase === 'outgoing' || phase === 'connecting') {
      store().set({ phase: 'active', connectedAt: connectedAt ?? Date.now() });
    }
  },
  onPeerLeft: () => {
    if (store().phase !== 'active') return;
    if (peerGoneTimer) clearTimeout(peerGoneTimer);
    peerGoneTimer = setTimeout(() => void hangUp(), PEER_GONE_GRACE_MS);
  },
  onDisconnected: () => {
    if (!isCallLive(store().phase)) return;
    void hangUp('Call dropped — check your network');
  },
};

/** Ends the call locally: leaves the room, stops ringing and the call service. */
async function teardown(message: string) {
  const { call } = store();
  clearTimers();

  store().set({ phase: 'ended', endedMessage: message });

  await Promise.all([leaveCallRoom(), stopCallService(), clearIncomingCall(call?.id)]);

  lingerTimer = setTimeout(() => {
    lingerTimer = null;
    if (store().phase !== 'ended') return;
    closeCallScreen();
    store().reset();
  }, ENDED_LINGER_MS);
}

function isBusy(): boolean {
  return isCallLive(store().phase);
}

// ─── What the user does ───────────────────────────────────────────────────────

/** Rings the other person on an order and opens the call screen. */
export async function placeCall(orderId: string, peer: CallPeerHint): Promise<void> {
  if (isBusy()) {
    openCallScreen();
    return;
  }

  if (!(await requestMicrophone())) {
    showToast.error('Allow the microphone to make in-app calls, or use the phone call instead.');
    return;
  }

  clearTimers();
  store().set({
    phase: 'outgoing',
    direction: 'outgoing',
    call: null,
    peer,
    muted: false,
    speaker: false,
    connectedAt: null,
    endedMessage: null,
  });
  openCallScreen();

  try {
    const { call, connection } = await callsApi.startCall(orderId);

    // Hung up before the server answered.
    if (store().phase !== 'outgoing') {
      void callsApi.endCall(call.id).catch(() => {});
      return;
    }

    store().set({ call, peer: call.callee });
    // Keeps the mic alive if the caller minimises the app while it rings.
    await startCallService(call.callee.name);
    await joinCallRoom(connection, roomEvents);
  } catch (error) {
    log.warn('Could not place the call', error);
    if (store().phase === 'outgoing') {
      await teardown(parseApiError(error, { fallback: 'Could not start the call' }));
    }
  }
}

/** The callee answers, from the call screen or the notification's Answer button. */
export async function answer(callId?: string): Promise<void> {
  const current = store();
  const id = callId ?? current.call?.id;
  if (!id) return;

  if (answeringId === id || (current.call?.id === id && current.phase === 'active')) {
    openCallScreen();
    return;
  }
  answeringId = id;

  try {
    await answerNow(id);
  } finally {
    answeringId = null;
  }
}

async function answerNow(id: string): Promise<void> {
  if (!(await requestMicrophone())) {
    showToast.error('Allow the microphone to answer in-app calls.');
    return;
  }

  clearTimers();
  store().set({ phase: 'connecting', direction: 'incoming', endedMessage: null });
  openCallScreen();
  await clearIncomingCall(id);

  try {
    const { call, connection } = await callsApi.acceptCall(id);
    if (store().phase !== 'connecting') {
      // Hung up while the answer was on its way.
      void callsApi.endCall(call.id).catch(() => {});
      return;
    }

    store().set({ call, peer: call.caller, connectedAt: Date.now() });
    await startCallService(call.caller.name);
    await joinCallRoom(connection, roomEvents);
    store().set({ phase: 'active' });
  } catch (error) {
    log.warn('Could not answer the call', error);
    await teardown(parseApiError(error));
  }
}

export async function decline(callId?: string): Promise<void> {
  const id = callId ?? store().call?.id;
  if (!id) return;

  await clearIncomingCall(id);
  if (store().call?.id === id) await teardown('Call declined');

  try {
    await callsApi.declineCall(id);
  } catch (error) {
    log.warn('Could not decline the call', error);
  }
}

export async function hangUp(message?: string): Promise<void> {
  const { call, direction, phase } = store();
  if (!isCallLive(phase)) return;

  const outgoingUnanswered = direction === 'outgoing' && phase === 'outgoing';
  await teardown(message ?? (outgoingUnanswered ? 'Call cancelled' : 'Call ended'));

  if (call) {
    try {
      await callsApi.endCall(call.id);
    } catch (error) {
      log.warn('Could not end the call on the server', error);
    }
  }
}

export async function toggleMute(): Promise<void> {
  const muted = !store().muted;
  store().set({ muted });
  await setMuted(muted);
}

export async function toggleSpeaker(): Promise<void> {
  const speaker = !store().speaker;
  store().set({ speaker });
  await setSpeaker(speaker);
}

// ─── What the server tells us ─────────────────────────────────────────────────

/** CALL_INCOMING over the socket, or a ringing notification the app was opened from. */
export async function receiveIncoming(call: Call): Promise<void> {
  if (call.status !== 'RINGING') return;
  if (call.callee.id !== myUserId()) return;

  const current = store();
  if (current.call?.id === call.id) {
    openCallScreen();
    return;
  }

  // Already on another call: leave this one ringing in the notification shade.
  if (isBusy()) {
    await showIncomingCall({
      callId: call.id,
      orderId: call.orderId,
      orderCode: call.orderCode,
      callerName: call.caller.name,
      callerRole: call.caller.role,
      createdAt: call.createdAt,
    });
    return;
  }

  clearTimers();
  store().set({
    phase: 'incoming',
    direction: 'incoming',
    call,
    peer: call.caller,
    muted: false,
    speaker: false,
    connectedAt: null,
    endedMessage: null,
  });

  // The notification is the ringtone, with the app open too.
  await showIncomingCall({
    callId: call.id,
    orderId: call.orderId,
    orderCode: call.orderCode,
    callerName: call.caller.name,
    callerRole: call.caller.role,
    createdAt: call.createdAt,
  });
  openCallScreen();
}

/** CALL_ACCEPTED: the callee picked up. */
export function receiveAccepted(call: Call): void {
  const current = store();
  if (current.call?.id !== call.id) return;

  if (current.direction === 'outgoing') {
    // "Ringing…" turns into the timer once the callee is actually in the room.
    store().set({ call });
    return;
  }

  // We are the callee and answered on another device.
  if (current.phase === 'incoming') void teardown('Answered on another device');
}

/** CALL_ENDED: the other side hung up, declined, or nobody answered. */
export function receiveEnded(call: Call): void {
  void clearIncomingCall(call.id);

  const current = store();
  if (current.call?.id !== call.id || !isCallLive(current.phase)) return;

  if (call.endReason === 'MISSED' && current.direction === 'incoming') {
    void showMissedCall(call.caller.name, call.orderId);
  }

  void teardown(endedMessageFor(call.endReason, current.direction === 'outgoing'));
}

/** Opening the app from a ringing notification: pick the call up where it is. */
export async function resumeRingingCall(callId: string): Promise<void> {
  if (store().call?.id === callId) {
    openCallScreen();
    return;
  }

  try {
    const call = await callsApi.getCall(callId);
    if (call.status === 'RINGING') {
      await receiveIncoming(call);
      return;
    }
    await clearIncomingCall(callId);
    if (call.status === 'ENDED' && call.endReason === 'MISSED') showToast.info('You missed this call');
  } catch {
    await clearIncomingCall(callId);
  }
}
