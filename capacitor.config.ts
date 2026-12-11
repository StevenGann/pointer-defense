import type { CapacitorConfig } from '@capacitor/cli';

/**
 * The Android shell for Pointer Defense.
 *
 * The Capacitor project is generated in CI (`npx cap add android`) rather than committed: it is a
 * large, regenerable Gradle tree, and the only things it needs from this repo are `webDir` and the
 * app identity below. If the generated project ever needs hand edits, commit it then.
 */
const config: CapacitorConfig = {
  appId: 'com.stevengann.pointerdefense',
  appName: 'Pointer Defense',
  webDir: 'dist',
  android: {
    // The game is a canvas that fills the window; a WebView background colour only shows during the
    // first paint, and the game's own desktop teal is a better first frame than white.
    backgroundColor: '#008080',
  },
};

export default config;
