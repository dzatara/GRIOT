#!/bin/bash
# Builds the beta APK on this Mac, because GitHub will not give the account a runner and EAS's free tier
# cannot hold the Gradle build in memory.
#
# The SDK lives at /tmp/android-sdk for one reason: Google's sdkmanager builds its java command with `eval`
# and this machine's home has a space in it. /tmp is wiped on reboot - re-runnable, and honest about it.
set -euo pipefail

PROJECT="/Volumes/MiniEXT2 2/Users/selomafatsiawo/Hermes-Workspace/Projects/GRIOT"
export JAVA_HOME=/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home
export ANDROID_HOME="${ANDROID_HOME:-/tmp/android-sdk}"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
export PATH="$JAVA_HOME/bin:$ANDROID_HOME/platform-tools:$ANDROID_HOME/cmdline-tools/latest/bin:/opt/homebrew/bin:/usr/bin:/bin"

cd "$PROJECT"

echo "== java: $("$JAVA_HOME/bin/java" -version 2>&1 | head -1)"
echo "== sdk: $ANDROID_HOME ($(du -sh "$ANDROID_HOME" 2>/dev/null | cut -f1))"
echo "== compile sdk available: $(ls "$ANDROID_HOME/platforms" 2>/dev/null | tr '\n' ' ')"
echo "== ndk: $(ls "$ANDROID_HOME/ndk" 2>/dev/null | tr '\n' ' ')"

# The native project is generated, not committed: app.json plus the config plugins are the source of truth.
if [ ! -d android ]; then
  echo "== generating android/"
  CI=1 npx expo prebuild --platform android --no-install
fi

echo "== gradle properties in force:"
grep -E 'org.gradle.jvmargs|org.gradle.parallel|org.gradle.workers.max|reactNativeArchitectures' android/gradle.properties || true

echo "== assembling"
cd android
./gradlew assembleRelease --no-daemon --stacktrace

echo "== artifact:"
ls -lh app/build/outputs/apk/release/*.apk
