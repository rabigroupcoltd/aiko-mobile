import { registerRootComponent } from 'expo';

import App from './App';
import './src/services/backgroundLocation';
import { ensureNotificationChannel } from './src/services/notificationChannel';
import { setupPlatform } from './src/services/platformSetup';
import { registerPushBackgroundHandler } from './src/services/pushBackgroundHandler';
import { registerCallBackgroundHandlers } from './src/services/calls/callBackground';
import { setupCallRuntime } from './src/services/calls/callAudio';

// WebRTC for LiveKit in-app calls; before anything creates a room.
setupCallRuntime();

setupPlatform();

registerPushBackgroundHandler();
registerCallBackgroundHandlers();

void ensureNotificationChannel();

registerRootComponent(App);
