import { registerRootComponent } from 'expo';

import App from './App';
import './src/services/backgroundLocation';
import { ensureNotificationChannel } from './src/services/notificationChannel';
import { registerPushBackgroundHandler } from './src/services/pushBackgroundHandler';
import { registerCallBackgroundHandlers } from './src/services/calls/callBackground';
import { setupCallRuntime } from './src/services/calls/callAudio';

// WebRTC for LiveKit in-app calls; before anything creates a room.
setupCallRuntime();

registerPushBackgroundHandler();
registerCallBackgroundHandlers();

void ensureNotificationChannel();

registerRootComponent(App);
