import type { ItemKind } from '../../contracts/common';

/**
 * The golden set for T15.
 *
 * The acceptance is "at least 70% of time blocks extracted correctly", which is a *measurement*, so
 * it needs data and a scorer. Two sets, on purpose:
 *
 * - **development** — written while building the rules, and fair game to tune against.
 * - **held out** — written before tuning and evaluated without touching the rules afterwards. It is
 *   small, so it proves little on its own, but it is the only number here that is not self-fulfilling.
 *
 * A time block counts as correct when the engine produces an item at the same start minute whose
 * title contains at least one of the expected keywords.
 */
export interface ExpectedBlock {
  start: number;
  keywords: string[];
  kind?: ItemKind;
}

export interface GoldenSample {
  id: string;
  locale: 'en' | 'fr';
  text: string;
  expected: ExpectedBlock[];
}

export const developmentSamples: GoldenSample[] = [
  { id: 'dev-01', locale: 'en', text: 'Call Kofi at 9 about the studio quote.', expected: [{ start: 540, keywords: ['kofi'] }] },
  { id: 'dev-02', locale: 'en', text: 'Gym at 6pm for an hour.', expected: [{ start: 1080, keywords: ['gym'] }] },
  { id: 'dev-03', locale: 'en', text: 'I need to email the accountant at 10:30.', expected: [{ start: 630, keywords: ['accountant', 'email'] }] },
  { id: 'dev-04', locale: 'en', text: 'Meeting with Ama at 2pm, then edit the deck at 4.', expected: [{ start: 840, keywords: ['ama'] }, { start: 960, keywords: ['deck'] }] },
  { id: 'dev-05', locale: 'en', text: 'Walk at 7 before work.', expected: [{ start: 420, keywords: ['walk'] }] },
  { id: 'dev-06', locale: 'en', text: 'Pay the rent by noon.', expected: [{ start: 720, keywords: ['rent'] }] },
  { id: 'dev-07', locale: 'en', text: 'Finished the deck at 11.', expected: [{ start: 660, keywords: ['deck'] }] },
  { id: 'dev-08', locale: 'en', text: 'Spent 40 cedis on lunch at 12:30.', expected: [{ start: 750, keywords: ['lunch'] }] },
  { id: 'dev-08b', locale: 'en', text: 'Spent 40 cedis on lunch.', expected: [] },
  { id: 'dev-09', locale: 'en', text: 'Call the bank at 9am and send the invoice at 3pm.', expected: [{ start: 540, keywords: ['bank'] }, { start: 900, keywords: ['invoice'] }] },
  { id: 'dev-10', locale: 'en', text: 'Review the contract at 08:15 for 45 minutes.', expected: [{ start: 495, keywords: ['contract'] }] },
  { id: 'dev-11', locale: 'en', text: 'Dinner with Selorm at 7:30pm.', expected: [{ start: 1170, keywords: ['dinner'] }] },
  { id: 'dev-12', locale: 'fr', text: 'Appeler Kofi à 9h au sujet du devis.', expected: [{ start: 540, keywords: ['kofi'] }] },
  { id: 'dev-13', locale: 'fr', text: 'Sport à 18h pendant une heure.', expected: [{ start: 1080, keywords: ['sport'] }] },
  { id: 'dev-14', locale: 'fr', text: 'Envoyer la facture à 15h30.', expected: [{ start: 930, keywords: ['facture'] }] },
  { id: 'dev-15', locale: 'fr', text: 'Marché à 7h du matin.', expected: [{ start: 420, keywords: ['marché'] }] },
];

export const heldOutSamples: GoldenSample[] = [
  { id: 'held-01', locale: 'en', text: 'Call the dentist at 8:45 and book the car at 5pm.', expected: [{ start: 525, keywords: ['dentist'] }, { start: 1020, keywords: ['car'] }] },
  { id: 'held-02', locale: 'en', text: 'Standup at 9:15 with the team.', expected: [{ start: 555, keywords: ['standup', 'team'] }] },
  { id: 'held-03', locale: 'en', text: 'Gym at midday for 30 minutes.', expected: [{ start: 720, keywords: ['gym'] }] },
  { id: 'held-04', locale: 'en', text: 'Pay Ama 250 cedis for the photos at 6pm.', expected: [{ start: 1080, keywords: ['ama', 'photos'] }] },
  { id: 'held-05', locale: 'fr', text: 'Réunion à 10h avec le client.', expected: [{ start: 600, keywords: ['réunion', 'client'] }] },
  { id: 'held-06', locale: 'fr', text: 'Payer le loyer à midi.', expected: [{ start: 720, keywords: ['loyer'] }] },
  { id: 'held-07', locale: 'en', text: 'Write the report at 11pm.', expected: [{ start: 1380, keywords: ['report'] }] },
  { id: 'held-08', locale: 'en', text: 'Lunch with Kofi at 1pm.', expected: [{ start: 780, keywords: ['lunch'] }] },
];

/**
 * Messy set: what a person actually says at 06:00 — false starts, filler, spoken numbers, a
 * correction mid-sentence, no punctuation. Written to find the ceiling, not to be passed.
 *
 * Expectation is deliberately modest: only the blocks a human would still call a time block.
 */
export const stressSamples: GoldenSample[] = [
  { id: 'stress-01', locale: 'en', text: 'um so I need to call Kofi like around nine thirty about the quote', expected: [{ start: 570, keywords: ['kofi'] }] },
  { id: 'stress-02', locale: 'en', text: 'gym at six thirty maybe if I have energy', expected: [{ start: 1110, keywords: ['gym'] }] },
  { id: 'stress-03', locale: 'en', text: 'send the invoice to Ama at 15h and also call the bank no wait at 10', expected: [{ start: 900, keywords: ['invoice'] }] },
  { id: 'stress-04', locale: 'fr', text: 'euh je dois appeler Kofi vers neuf heures et demie pour le devis', expected: [{ start: 570, keywords: ['kofi'] }] },
  { id: 'stress-05', locale: 'en', text: 'meeting moved to 3 no 4 with the client', expected: [{ start: 960, keywords: ['client'] }] },
  { id: 'stress-06', locale: 'en', text: 'pay rent lunch with ama gym in the evening send deck to selorm', expected: [{ start: 1200, keywords: ['gym'] }] },
];

export const allSamples = [...developmentSamples, ...heldOutSamples, ...stressSamples];

export const countBlocks = (samples: GoldenSample[]) =>
  samples.reduce((sum, sample) => sum + sample.expected.length, 0);
