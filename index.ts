import { registerRootComponent } from 'expo';

import App from './App';
import './src/services/backgroundLocation';
import { ensureNotificationChannel } from './src/services/notificationChannel';
import { setupPlatform } from './src/services/platformSetup';
import { registerPushBackgroundHandler } from './src/services/pushBackgroundHandler';

setupPlatform();

registerPushBackgroundHandler();

void ensureNotificationChannel();

registerRootComponent(App);
