export type PrivacyLevel = 'basic' | 'assisted' | 'own';

export interface PrivacyLevelVM {
  level: PrivacyLevel;
  title: string;
  body: string;
  badge?: string;
  selected: boolean;
  disabled: boolean;
}

export interface OnboardingAIVM {
  title: string;
  subtitle: string;
  levels: PrivacyLevelVM[];
  footnote: string;
  nextLabel: string;
  skipLabel: string;
}

export interface OnboardingAICommands {
  selectLevel(level: PrivacyLevel): void;
  next(): void;
  skip(): void;
}
