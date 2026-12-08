/**
 * Metro watches this project from an external volume, where native file events do not
 * fire reliably: edits are saved but the served bundle keeps the previous transform.
 * Polling costs a little CPU and makes fast refresh actually work here.
 */
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

config.watcher = {
  ...(config.watcher ?? {}),
  usePolling: true,
  interval: 600,
};

module.exports = config;
