import { createNativePlatformSpeech, type NativeSpeechBridge } from '../src/ai/engines/nativePlatformSpeech';
import { createTranscriber } from '../src/ai/transcriber';

function bridge(overrides: Partial<Awaited<ReturnType<NativeSpeechBridge['capabilities']>>> = {}) {
  const calls = { auth: 0, transcribe: [] as Array<{ path: string; language: string; onDevice: boolean }> };

  const fake: NativeSpeechBridge = {
    capabilities: async () => ({
      available: true,
      supportsOnDevice: true,
      authorised: true,
      ...overrides,
    }),
    requestAuthorization: async () => {
      calls.auth += 1;
      return 'authorised';
    },
    transcribeFile: async (path, language, onDevice) => {
      calls.transcribe.push({ path, language, onDevice });
      return { text: 'Call Kofi about the quote', confidence: 0.82 };
    },
  };

  return { fake, calls };
}

const reader = {
  read: async (file: string) => ({
    bytes: new Uint8Array([1]),
    mimeType: 'audio/m4a',
    filename: file,
  }),
};

describe('the native bridge', () => {
  it('does not exist in builds without it, and says so by returning null', () => {
    expect(createNativePlatformSpeech('android', null)).toBeNull();
  });

  it('names the platform recogniser it is using', () => {
    const { fake } = bridge();
    expect(createNativePlatformSpeech('ios', fake)!.name).toBe('platform:ios:siri');
    expect(createNativePlatformSpeech('android', fake)!.name).toBe('platform:android:mlkit');
    expect(createNativePlatformSpeech('android', fake)!.usesNetwork).toBe(false);
  });

  it('speaks BCP-47 to the model, not our two-letter codes', async () => {
    const { fake, calls } = bridge();
    const speech = createNativePlatformSpeech('android', fake)!;

    await speech.transcribeFile('seg-0.m4a', 'fr');
    expect(calls.transcribe[0]!.language).toBe('fr-FR');
  });

  it('asks for permission before the first transcription', async () => {
    const { fake, calls } = bridge();
    await createNativePlatformSpeech('ios', fake)!.transcribeFile('seg-0.m4a', 'en');
    expect(calls.auth).toBe(1);
  });

  it('says the model still needs downloading instead of just failing', async () => {
    const { fake } = bridge({ available: false, downloadable: true });
    await expect(
      createNativePlatformSpeech('android', fake)!.transcribeFile('seg-0.m4a', 'en'),
    ).rejects.toThrow(/download/i);
  });

  it('refuses when the device cannot transcribe on-device and that was required', async () => {
    const { fake } = bridge({ supportsOnDevice: false });
    await expect(
      createNativePlatformSpeech('ios', fake, { requireOnDevice: true })!.transcribeFile('seg-0.m4a', 'en'),
    ).rejects.toThrow(/on-device/i);
  });

  it('passes the on-device demand through to the platform', async () => {
    const { fake, calls } = bridge();
    await createNativePlatformSpeech('ios', fake, { requireOnDevice: true })!.transcribeFile('seg-0.m4a', 'en');
    expect(calls.transcribe[0]!.onDevice).toBe(true);
  });
});

describe('the transcriber the app calls', () => {
  it('includes the platform recogniser when the bridge is present', () => {
    const { fake } = bridge();
    const transcriber = createTranscriber(
      { provider: 'auto' },
      { platform: 'android', bridge: fake, reader },
    );
    expect(transcriber.engines).toEqual(['platform:android:mlkit']);
  });

  it('has no engines at all in Expo Go, and fails rather than inventing text', async () => {
    const transcriber = createTranscriber(
      { provider: 'auto' },
      { platform: 'android', bridge: null, reader },
    );

    expect(transcriber.engines).toEqual([]);
    const outcome = await transcriber.transcribe({ file: 'seg-0.m4a', language: 'en' });
    expect(outcome.ok).toBe(false);
    if (!outcome.ok) {
      expect(outcome.code).toBe('model-unavailable');
      expect(outcome.retainAudio).toBe(true);
    }
  });

  it('still prefers a user endpoint over the phone', () => {
    const { fake } = bridge();
    const transcriber = createTranscriber(
      {
        provider: 'auto',
        endpoint: { baseUrl: 'https://api.example.com/v1', apiKey: 'k', transcribeModel: 'whisper-1' },
      },
      { platform: 'ios', bridge: fake, reader },
    );
    expect(transcriber.engines[0]).toBe('own:whisper-1');
    expect(transcriber.engines).toContain('platform:ios:siri');
  });
});

/**
 * The model download is a wait, not a failure.
 *
 * The engine used to refuse with "the on-device model still needs its one-time download" and nothing in the app
 * ever called downloadModel: on a new phone the first check-in could not succeed, and no amount of recording
 * helped. The download now happens where the engine is asked to work, once per process.
 */
describe('the one-time model download', () => {
  it('downloads the model and then transcribes, instead of giving up', async () => {
    let available = false;
    let downloads = 0;

    const fake: NativeSpeechBridge = {
      capabilities: async () => ({
        available,
        downloadable: !available,
        supportsOnDevice: true,
        authorised: true,
      }),
      requestAuthorization: async () => 'authorised',
      downloadModel: async () => {
        downloads += 1;
        available = true;
        return true;
      },
      transcribeFile: async () => ({ text: 'Call the studio about the mix' }),
    };

    const result = await createNativePlatformSpeech('android', fake)!.transcribeFile('seg-0.m4a', 'en');
    expect(downloads).toBe(1);
    expect(result.text).toBe('Call the studio about the mix');
  });

  it('tries the download only once, so a failure does not repeat on every check-in', async () => {
    let downloads = 0;
    const fake: NativeSpeechBridge = {
      capabilities: async () => ({ available: false, downloadable: true, supportsOnDevice: true, authorised: true }),
      requestAuthorization: async () => 'authorised',
      downloadModel: async () => {
        downloads += 1;
        return true;
      },
      transcribeFile: async () => ({ text: 'never' }),
    };

    const speech = createNativePlatformSpeech('android', fake)!;
    await expect(speech.transcribeFile('seg-0.m4a', 'en')).rejects.toThrow(/download/i);
    await expect(speech.transcribeFile('seg-1.m4a', 'en')).rejects.toThrow(/download/i);
    expect(downloads).toBe(1);
  });
});
