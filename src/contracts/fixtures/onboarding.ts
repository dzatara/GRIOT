import type { OnboardingAIVM } from '../onboarding';

export const onboardingAI: OnboardingAIVM = {
  title: 'How much AI do you want?',
  subtitle: 'You can change this at any time.',
  levels: [
    { level: 'basic', title: 'On this phone', body: 'Nothing you say leaves your phone. Planning and sorting happen on the device.', selected: false, disabled: false },
    { level: 'assisted', title: 'GRIOT AI', body: 'Your text is sent to an AI service to organise it. Audio stays on your phone.', selected: true, disabled: false },
    { level: 'own', title: 'Your own AI', body: "Use your own API key with the provider you choose. The key stays in your phone's keychain.", badge: 'Coming soon', selected: false, disabled: true },
  ],
  footnote: 'Nothing is sent until you confirm.',
  nextLabel: 'Next',
  skipLabel: 'Skip',
};
