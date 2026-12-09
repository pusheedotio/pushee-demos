import { Pushee } from '@pushee/react-native-expo';
import Constants from 'expo-constants';
import { registerRootComponent } from 'expo';

import App from './App';
import { log, update } from './src/debug';

const PLACEHOLDER_KEY = 'pk_demo_replace_me';
const appKey = (Constants.expoConfig?.extra as { pusheeAppKey?: string } | undefined)?.pusheeAppKey ?? '';

if (appKey === PLACEHOLDER_KEY) {
  update({ lastError: `app.json extra.pusheeAppKey is still "${PLACEHOLDER_KEY}": registration will be rejected until you set your pk_ key.` });
}

// Initialise outside React, before the first render, so a tap that launched the app is reported.
// consentRequired: nothing is sent to Pushee until the onboarding consent toggle is switched on.
Pushee.init({
  appKey,
  consentRequired: true,
  logLevel: 'debug',
  // A real app fetches the identity hash for the signed-in user from ITS backend; the server demos
  // serve one at POST http://<host>:8787/identity-hash. This demo signs in without verification.
  identityHashProvider: async () => null,
})
  .then(() => log('init: ok'))
  .catch((e: Error) => update({ lastError: `init: ${e.message}` }))
  .finally(() => update({ ready: true }));

registerRootComponent(App);
