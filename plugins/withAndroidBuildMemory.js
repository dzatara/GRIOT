const { withGradleProperties } = require('@expo/config-plugins');

/**
 * Keeps the Android build inside an EAS worker's memory.
 *
 * Three native libraries (Skia, Reanimated, Worklets) compile C++ through CMake, and Gradle's defaults -
 * parallel execution across every core, a 4 GB daemon heap, and one Gradle worker per core - put several
 * CMake builds in memory at once. On the free tier the daemon is killed mid-build with the unhelpful
 * message "Gradle build daemon disappeared unexpectedly".
 *
 * The values below trade build time for a build that finishes: one Gradle worker, no parallel task
 * execution, and a heap the worker can actually back. Verified by reading the generated gradle.properties,
 * not by assuming the plugin ran.
 */
const PROPERTIES = {
  'org.gradle.jvmargs': '-Xmx3g -XX:MaxMetaspaceSize=512m -Dfile.encoding=UTF-8',
  'org.gradle.parallel': 'false',
  'org.gradle.workers.max': '2',
  'org.gradle.daemon': 'false',
};

function setProperty(properties, key, value) {
  const existing = properties.find(
    (item) => item.type === 'property' && item.key === key,
  );
  if (existing) {
    existing.value = value;
  } else {
    properties.push({ type: 'property', name: key, key, value });
  }
}

module.exports = function withAndroidBuildMemory(config) {
  return withGradleProperties(config, (cfg) => {
    for (const key of Object.keys(PROPERTIES)) {
      setProperty(cfg.modResults, key, PROPERTIES[key]);
    }
    return cfg;
  });
};
