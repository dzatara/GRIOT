import { z } from 'zod';

import type { ItemKind } from '../../contracts/common';
import { KINDS as ITEM_KINDS } from './types';

/**
 * Validation at the engine boundary.
 *
 * A cloud engine can answer with anything: prose, a truncated payload, an item missing a title. This
 * schema is where that stops. The failure rule from the spec leans on it — an invalid result falls
 * back to saving the transcript as a single note, so a bad response must be *detected*, not coerced.
 */

// Typed as the contract's ItemKind, not `string`: otherwise every consumer downstream has to
// re-narrow what the schema already guaranteed.
const kindSchema = z.enum(ITEM_KINDS as unknown as [ItemKind, ...ItemKind[]]);

export const organiseItemSchema = z.object({
  kind: kindSchema,
  title: z.string().trim().min(1).max(200),
  start: z.number().int().min(0).max(24 * 60 - 1).nullable(),
  duration_min: z.number().int().min(0).max(24 * 60).nullable(),
  amount: z.number().finite().nullable(),
  currency: z
    .string()
    .trim()
    .length(3)
    .transform((value) => value.toUpperCase())
    .nullable(),
  tags: z.array(z.string().trim().min(1).max(40)).max(8).default([]),
  confidence: z.number().min(0).max(1),
  source_span: z.string().min(1).max(2000),
});

export const organiseResultSchema = z.object({
  items: z.array(organiseItemSchema).max(60),
  mood_words: z.array(z.string().trim().min(1).max(30)).max(5).default([]),
  summary: z.string().max(500).default(''),
  engine: z.enum(['basic', 'cloud', 'own']),
});

export type ParsedOrganiseResult = z.infer<typeof organiseResultSchema>;

export type ValidationOutcome =
  | { ok: true; result: ParsedOrganiseResult }
  | { ok: false; problem: string };

/** Never throws at the caller: an invalid parse is a value, because the fallback path needs it. */
export function validateOrganiseResult(input: unknown): ValidationOutcome {
  const parsed = organiseResultSchema.safeParse(input);
  if (parsed.success) return { ok: true, result: parsed.data };

  const first = parsed.error.issues[0];
  const where = first?.path.join('.') || 'result';
  return { ok: false, problem: `${where}: ${first?.message ?? 'invalid'}` };
}

/**
 * The spec's fallback: when an engine fails or answers nonsense, the transcript is still saved — as
 * one note. A recording must never produce nothing.
 */
export function transcriptAsNote(text: string, locale: 'en' | 'fr'): ParsedOrganiseResult {
  const trimmed = text.trim();
  return {
    items: trimmed
      ? [
          {
            kind: 'note',
            title: trimmed.slice(0, 200),
            start: null,
            duration_min: null,
            amount: null,
            currency: null,
            tags: [],
            confidence: 1,
            source_span: trimmed.slice(0, 2000),
          },
        ]
      : [],
    mood_words: [],
    summary: locale === 'fr' ? 'Transcription conservée.' : 'Transcript kept.',
    engine: 'basic',
  };
}
