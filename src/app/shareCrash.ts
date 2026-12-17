import { Share } from 'react-native';

import { exportCrashJson } from './crashRecording';

/**
 * Hands the crash log to a person, on the device, with no network call.
 *
 * The decision for the beta is on-device only: nothing is uploaded, so the file has to leave the phone
 * some other way. The app's own directory is private to the app, which means "exported as JSON" was only
 * half true until this existed — the file was written and there was no way for a tester to reach it.
 *
 * `Share` is core React Native: no dependency, no permission, no build change. The text lands in whatever
 * the user picks (mail, a message to us, a note), and cancelling is not an error.
 */
export async function shareCrashReport(): Promise<'shared' | 'unavailable'> {
  try {
    await Share.share({
      title: 'GRIOT crash log',
      message: exportCrashJson(),
    });
    return 'shared';
  } catch {
    // A dismissed share sheet throws on Android. That is a choice, not a fault, and must not become a
    // second crash inside the screen that exists to report the first.
    return 'unavailable';
  }
}
