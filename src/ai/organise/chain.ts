import type { AIEngine, OrganiseInput, OrganiseResult } from './types';
import { transcriptAsNote } from './schema';

/**
 * The engine chain: try in order, take the first answer that is not a placeholder.
 *
 * Why this exists rather than a single "try/catch": a remote engine that fails still returns a result
 * — the transcript as a note, flagged `degraded`. Treating that as success would let a cloud outage
 * quietly replace structured items with one blob, and the user would never know their plan was not
 * extracted. So degradation is a first-class outcome and the chain keeps walking.
 *
 * The last resort is always the note. An entry must never end up with nothing.
 */
export interface ChainAttempt {
  engine: string;
  ok: boolean;
  problem?: string;
}

export interface ChainOutcome {
  result: OrganiseResult;
  attempts: ChainAttempt[];
}

export function createOrganiseChain(engines: AIEngine[]): {
  organise(input: OrganiseInput): Promise<ChainOutcome>;
} {
  if (engines.length === 0) throw new Error('the organiser chain needs at least one engine');

  return {
    async organise(input: OrganiseInput): Promise<ChainOutcome> {
      const attempts: ChainAttempt[] = [];
      let placeholder: OrganiseResult | null = null;

      for (const engine of engines) {
        try {
          const result = await engine.organise(input);
          const empty = result.items.length === 0 && input.text.trim().length > 0;

          if (!result.degraded && !empty) {
            attempts.push({ engine: engine.id, ok: true });
            return { result, attempts };
          }

          attempts.push({
            engine: engine.id,
            ok: false,
            problem: result.degraded ? 'degraded' : 'empty',
          });
          placeholder ??= result;
        } catch (error) {
          // An engine that throws is the same as one that degrades: keep walking.
          attempts.push({
            engine: engine.id,
            ok: false,
            problem: error instanceof Error ? error.message : String(error),
          });
        }
      }

      return {
        result: placeholder ?? { ...transcriptAsNote(input.text, input.locale), degraded: true },
        attempts,
      };
    },
  };
}
