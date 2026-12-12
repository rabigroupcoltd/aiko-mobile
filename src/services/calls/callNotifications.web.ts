// Web build: no notification shade or foreground service. An incoming call
// rings with a tone generated in the page, vibrates where the browser allows,
// and — if the tab is in the background and notifications are allowed — shows
// a browser notification. A closed tab cannot ring (no web push yet).

export const CALL_RING_CHANNEL_ID = 'aiko-calls';

export const CALL_ACTIONS = {
  ACCEPT: 'call-accept',
  DECLINE: 'call-decline',
  HANG_UP: 'call-hangup',
} as const;

export const ringingNotificationId = (callId: string) => `call:${callId}`;
export const isRingingNotificationId = (id?: string) => Boolean(id?.startsWith('call:'));

export interface IncomingCallDisplay {
  callId: string;
  orderId?: string;
  orderCode?: string | null;
  callerName?: string | null;
  callerRole?: string | null;
  createdAt?: string;
  ringSeconds?: number;
}

let ringingId: string | null = null;
let context: AudioContext | null = null;
let ringTimer: ReturnType<typeof setInterval> | null = null;
let stopTimer: ReturnType<typeof setTimeout> | null = null;
let browserNotice: Notification | null = null;

export function registerCallForegroundService(): void {}

/** Two short tones, like a phone ring. */
function ringOnce() {
  if (!context) return;
  const start = context.currentTime;

  for (const offset of [0, 0.45]) {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = 440;
    gain.gain.setValueAtTime(0, start + offset);
    gain.gain.linearRampToValueAtTime(0.2, start + offset + 0.02);
    gain.gain.setValueAtTime(0.2, start + offset + 0.35);
    gain.gain.linearRampToValueAtTime(0, start + offset + 0.4);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(start + offset);
    oscillator.stop(start + offset + 0.42);
  }

  navigator.vibrate?.([400, 200, 400]);
}

function stopRinging() {
  if (ringTimer) clearInterval(ringTimer);
  if (stopTimer) clearTimeout(stopTimer);
  ringTimer = null;
  stopTimer = null;
  ringingId = null;
  navigator.vibrate?.(0);
  browserNotice?.close();
  browserNotice = null;
}

export async function showIncomingCall(call: IncomingCallDisplay): Promise<void> {
  if (typeof window === 'undefined') return;
  if (ringingId === call.callId) return;
  stopRinging();
  ringingId = call.callId;

  try {
    const AudioCtx = window.AudioContext ?? (window as any).webkitAudioContext;
    context = context ?? (AudioCtx ? new AudioCtx() : null);
    if (context?.state === 'suspended') await context.resume().catch(() => {});
  } catch {
    context = null;
  }

  ringOnce();
  ringTimer = setInterval(ringOnce, 3000);

  const ringMs = (call.ringSeconds ?? 35) * 1000;
  const elapsed = call.createdAt ? Date.now() - Date.parse(call.createdAt) : 0;
  stopTimer = setTimeout(stopRinging, Math.max(ringMs - (Number.isFinite(elapsed) ? elapsed : 0), 1000));

  if (document.hidden && 'Notification' in window && Notification.permission === 'granted') {
    try {
      browserNotice = new Notification(`${call.callerName || 'Someone'} is calling`, {
        body: 'Aiko call — tap to answer',
        tag: ringingNotificationId(call.callId),
        requireInteraction: true,
      });
      browserNotice.onclick = () => {
        window.focus();
        browserNotice?.close();
      };
    } catch {
      browserNotice = null;
    }
  }
}

export async function clearIncomingCall(callId?: string): Promise<void> {
  if (!callId || callId === ringingId) stopRinging();
}

export async function ringingCallIds(): Promise<string[]> {
  return [];
}

export async function showMissedCall(callerName: string | null | undefined, _orderId?: string): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted' || !document.hidden) return;
  try {
    new Notification('Missed call', { body: `${callerName || 'Someone'} called you on Aiko` });
  } catch {
    // Some mobile browsers only allow notifications from a service worker.
  }
}

export async function startCallService(_peerName: string | null | undefined): Promise<void> {}

export async function stopCallService(): Promise<void> {}
