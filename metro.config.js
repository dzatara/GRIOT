/**
 * Polling watcher.
 *
 * This project lives on an external volume where native file events are unreliable:
 * edits reach disk but Metro keeps serving the previous transform. Polling costs a
 * little CPU and makes the bundle reflect the source.
 *
 * Note this does NOT fix fast refresh on its own — starting Metro with CI=1 disables
 * reloads entirely, so the app on the phone keeps running old code until it is
 * relaunched. Start without CI when iterating on a device.
 */
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

config.watcher = {
  ...(config.watcher ?? {}),
  usePolling: true,
  interval: 600,
};

module.exports = config;
