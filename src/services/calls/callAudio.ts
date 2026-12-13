import { AndroidAudioTypePresets, AudioSession, registerGlobals } from '@livekit/react-native';
import { PermissionsAndroid, Platform } from 'react-native';

import { createLogger } from '@/utils/logger';

const log = createLogger('call:audio');

let registered = false;

/** WebRTC globals for livekit-client. Once, before the first room is made. */
export function setupCallRuntime(): void {
  if (registered) return;
  registered = true;
  registerGlobals();
}

export async function requestMicrophone(): Promise<boolean> {
  if (Platform.OS !== 'android') return true; // iOS asks when the mic first opens

  try {
    const result = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO, {
      title: 'Allow microphone',
      message: 'Aiko needs the microphone so the other person can hear you on the call.',
      buttonPositive: 'Allow',
      buttonNegative: 'Not now',
    });
    return result === PermissionsAndroid.RESULTS.GRANTED;
  } catch (error) {
    log.warn('Microphone permission request failed', error);
    return false;
  }
}

/** Phone-call audio: earpiece by default, unless a headset or Bluetooth is connected. */
export async function startCallAudio(): Promise<void> {
  try {
    await AudioSession.configureAudio({
      android: {
        preferredOutputList: ['bluetooth', 'headset', 'earpiece', 'speaker'],
        audioTypeOptions: AndroidAudioTypePresets.communication,
      },
      ios: { defaultOutput: 'earpiece' },
    });
    await AudioSession.startAudioSession();
  } catch (error) {
    log.warn('Could not start the call audio session', error);
  }
}

export async function setSpeaker(on: boolean): Promise<void> {
  try {
    if (Platform.OS === 'ios') {
      await AudioSession.selectAudioOutput(on ? 'force_speaker' : 'default');
      return;
    }
    await AudioSession.selectAudioOutput(on ? 'speaker' : 'earpiece');
  } catch (error) {
    log.warn('Could not switch the speaker', error);
  }
}

export async function stopCallAudio(): Promise<void> {
  try {
    await AudioSession.stopAudioSession();
  } catch (error) {
    log.warn('Could not stop the call audio session', error);
  }
}

/** Native WebRTC plays remote audio by itself. */
export function attachRemoteAudio(_track: unknown): () => void {
  return () => {};
}
