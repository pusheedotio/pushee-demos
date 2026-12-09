import { defineConfig } from 'vite';

// @pushee/capacitor is linked from ../../.sdks (file: dependency) and has its own dev copy of
// @capacitor/core; dedupe keeps a single Capacitor runtime in the bundle.
export default defineConfig({
  resolve: { dedupe: ['@capacitor/core'] },
});
