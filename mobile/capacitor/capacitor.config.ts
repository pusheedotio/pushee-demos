import type { CapacitorConfig } from '@capacitor/cli';

import { PUSHEE_APP_KEY } from './src/config';

const config: CapacitorConfig = {
  // Must match the iOS bundle id / Android application id of the apps in your Pushee project.
  appId: 'io.pushee.demo.brewly',
  appName: 'Brewly',
  webDir: 'dist',
  plugins: {
    // With appKey here the SDK starts natively before the web view loads, so the tap that launched
    // the app is never missed. Keep these options identical to Pushee.init() in src/main.ts.
    Pushee: {
      appKey: PUSHEE_APP_KEY,
      consentRequired: true,
      openLaunchUrl: false,
    },
  },
};

export default config;
