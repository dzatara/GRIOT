const { withInfoPlist, withAndroidManifest } = require('expo/config-plugins');

/**
 * Speech recognition needs two things outside our code:
 *
 * - iOS: `NSSpeechRecognitionUsageDescription`. Without it the first transcription request crashes
 *   the app, and the string is user-visible in the permission dialog — so it says what actually
 *   happens rather than "improves your experience".
 * - Android: `RECORD_AUDIO`, which expo-audio already declares; declared here too so the module
 *   works even if someone strips audio recording from a build.
 */
function withSpeechRecognition(config) {
  const ios = withInfoPlist(config, (cfg) => {
    cfg.modResults.NSSpeechRecognitionUsageDescription =
      cfg.modResults.NSSpeechRecognitionUsageDescription ||
      'GRIOT turns what you say into text. With on-device transcription, the audio never leaves your phone.';
    return cfg;
  });

  return withAndroidManifest(ios, (cfg) => {
    const manifest = cfg.modResults;
    const permissions = manifest.manifest['uses-permission'] || [];
    const already = permissions.some(
      (entry) => entry.$ && entry.$['android:name'] === 'android.permission.RECORD_AUDIO',
    );
    if (!already) {
      permissions.push({ $: { 'android:name': 'android.permission.RECORD_AUDIO' } });
    }
    manifest.manifest['uses-permission'] = permissions;
    return cfg;
  });
}

module.exports = withSpeechRecognition;
