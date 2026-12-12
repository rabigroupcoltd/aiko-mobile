// Web build: the browser has WebRTC built in, picks the audio output itself,
// and asks for the microphone when the call first opens it.
import type { RemoteTrack } from 'livekit-client';

export function setupCallRuntime(): void {}

export async function requestMicrophone(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) return false;

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((track) => track.stop());
    return true;
  } catch {
    return false;
  }
}

export async function startCallAudio(): Promise<void> {}

/** Browsers do not let a page choose earpiece or speaker. */
export async function setSpeaker(_on: boolean): Promise<void> {}

export async function stopCallAudio(): Promise<void> {}

/** Browsers only play remote audio through an <audio> element on the page. */
export function attachRemoteAudio(track: unknown): () => void {
  const remote = track as RemoteTrack;
  const element = remote.attach();
  element.style.display = 'none';
  document.body.appendChild(element);

  return () => {
    remote.detach(element);
    element.remove();
  };
}
