/**
 * Local Expo module: platform speech recognition.
 *
 * The JS side is tested (see __tests__/native-bridge.test.ts). The Kotlin and Swift halves are
 * written but have never been compiled, because this machine has no Java runtime, no Android SDK,
 * no Gradle and no CocoaPods. Treat the first build as the first review of that code.
 */
module.exports = require('./plugin/withSpeechRecognition');
