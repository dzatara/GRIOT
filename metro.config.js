/**
 * Metro configuration.
 *
 * There is deliberately **no watcher polling here**. This project lives on an external volume where
 * native file events can be unreliable, and an earlier version of this file set
 * `watcher.usePolling` / `watcher.interval` — which current Metro does not accept. It warns that they
 * are unknown options and strips them, so the setting looked applied while doing nothing.
 *
 * The consequence, stated plainly: on this volume a source edit can occasionally not reach the bundler.
 * When a change does not appear on the device, `npx expo start --clear` is the reliable fix. Polling
 * would be nicer; pretending to have it is worse than knowing it is absent.
 */
const { getDefaultConfig } = require('expo/metro-config');

module.exports = getDefaultConfig(__dirname);
