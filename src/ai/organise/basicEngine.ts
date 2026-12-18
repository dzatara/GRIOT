import type { ItemKind } from '../../contracts/common';
import { qualifiesAsTask, toActionTitle } from './action';
import type { AIEngine, OrganiseInput, OrganiseItem, OrganiseResult } from './types';

/**
 * The basic engine: rules, no network, no model.
 *
 * It is the floor of the product — the engine that always exists, that the Basic privacy level uses
 * for everything, that keeps working offline, and that a cloud failure falls back to. So it is kept
 * deterministic and explainable: the same sentence always produces the same item, and every field it
 * fills has a rule behind it that a person could argue with.
 *
 * It is not clever. It cannot understand "push the quote meeting to Thursday". It finds times,
 * durations, amounts, a plausible kind, and enough of a title to edit. That is the job.
 */

const TIME_WORDS: Record<string, number> = {
  // English
  noon: 12 * 60, midday: 12 * 60, midnight: 0,
  morning: 9 * 60, afternoon: 14 * 60, evening: 20 * 60, tonight: 20 * 60,
  'after lunch': 14 * 60, 'before lunch': 11 * 60, 'after work': 18 * 60,
  // French
  midi: 12 * 60, minuit: 0, matin: 9 * 60, 'après-midi': 14 * 60, 'ce soir': 20 * 60,
  'apres-midi': 14 * 60, 'après midi': 14 * 60, 'après le déjeuner': 14 * 60,
};

const NUMBER_WORDS: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, half: 0.5,
  un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six_fr: 6, sept: 7, huit: 8, neuf: 9,
  dix: 10, onze: 11, douze: 12, demi: 0.5,
};

/** Priority order: the more specific claim wins over the generic one. */
const KIND_RULES: Array<{ kind: ItemKind; words: string[] }> = [
  { kind: 'dream', words: ['dream', 'dreamt', 'dreamed', 'rêve', 'rêvé', 'cauchem'] },
  { kind: 'expense', words: ['spent', 'paid', 'bought', 'cost', 'dépensé', 'payé', 'acheté', 'coûté'] },
  { kind: 'win', words: ['finished', 'done', 'won', 'completed', 'shipped', 'delivered', 'terminé', 'gagné', 'réussi', 'fini'] },
  { kind: 'idea', words: ['idea', 'what if', 'maybe we', 'could we', 'idée', 'et si'] },
  { kind: 'task', words: ['call', 'email', 'text', 'send', 'pay', 'buy', 'book', 'schedule', 'submit', 'prepare', 'review', 'fix', 'clean', 'meeting', 'appointment', 'appeler', 'envoyer', 'payer', 'acheter', 'réserver', 'préparer', 'rendez-vous'] },
  { kind: 'activity', words: ['gym', 'walk', 'walked', 'run', 'ran', 'swim', 'swam', 'ate', 'lunch', 'dinner', 'slept', 'drove', 'cooked', 'read', 'marché', 'couru', 'nagé', 'mangé', 'dormi', 'conduit', 'cuisiné', 'lu'] },
  { kind: 'thought', words: ['think', 'thought', 'felt', 'feeling', 'realised', 'realized', 'worried', 'miss', 'pensé', 'senti', 'inquiet'] },
];

/**
 * Reminders, which are tasks with a promise attached.
 *
 * "Remind me to call Mum at five" and "call Mum at five" produce the same job, but only one of them was
 * asked for by someone who expects to be reminded. Since items already store a JSON blob of extras, the
 * distinction travels as a tag rather than as a new column or a new kind.
 */
const REMINDER_PATTERNS = [
  /\bremind me\b/i,
  /\bdon'?t forget\b/i,
  /\bdo not forget\b/i,
  /\bremember to\b/i,
  /\bmake sure to\b/i,
  /\brappelle[- ]moi\b/i,
  /\bn'?oublie pas\b/i,
  /\bpense à\b/i,
];

function isReminder(clause: string): boolean {
  return REMINDER_PATTERNS.some((pattern) => pattern.test(clause));
}

const MOOD_WORDS = [
  'tired', 'happy', 'sad', 'stressed', 'calm', 'grateful', 'annoyed', 'proud', 'anxious',
  'fatigué', 'fatiguée', 'content', 'contente', 'triste', 'stressé', 'calme', 'reconnaissant', 'énervé', 'fier',
];

const CURRENCY_SYMBOLS: Record<string, string> = { $: 'USD', '€': 'EUR', '£': 'GBP' };
const CURRENCY_WORDS: Record<string, string> = {
  dollar: 'USD', dollars: 'USD', usd: 'USD',
  euro: 'EUR', euros: 'EUR', eur: 'EUR',
  pound: 'GBP', pounds: 'GBP', gbp: 'GBP',
  cedi: 'GHS', cedis: 'GHS', ghs: 'GHS',
};

const FILLER_PREFIXES = [
  'i need to', 'i have to', "i'll", 'i will', 'i should', 'we need to', 'we should', 'also',
  'then', 'and then', 'and', 'maybe', 'je dois', 'il faut', 'nous devons', 'puis', 'ensuite', 'et',
];

const VERB_STARTS =
  'call|send|email|text|book|pay|buy|write|edit|review|finish|prepare|submit|fix|clean|go|gym|walk|run|swim|eat|drive|cook|read|meet|appeler|envoyer|payer|acheter|réserver|préparer|écrire|aller|courir|nager|manger|lire';

function splitClauses(text: string): string[] {
  return text
    .split(
      new RegExp(
        // Sentence ends, spoken connectors, and "X and <verb> Y" — the last one only when the second
        // half starts with an action, so "salt and pepper" is not split into two items.
        `[.!?;\\n]+|\\s+(?:and then|then|et puis|puis|ensuite)\\s+|,?\\s+and\\s+(?=(?:${VERB_STARTS})\\b)`,
        'i',
      ),
    )
    .map((clause) => clause.trim())
    .filter((clause) => clause.length >= 3);
}

function findTime(clause: string): { minutes: number; span: string } | null {
  // 9:30, 09.30, 9h30
  const clock = clause.match(/\b(\d{1,2})\s*[:.h]\s*(\d{2})\s*(am|pm)?\b/i);
  if (clock) {
    let hours = Number(clock[1]);
    const minutes = Number(clock[2]);
    const meridiem = clock[3];
    // "7:30pm" is 19:30. Reading the clock and ignoring the meridiem put an evening dinner at 07:30.
    if (meridiem) {
      if (/pm/i.test(meridiem) && hours < 12) hours += 12;
      if (/am/i.test(meridiem) && hours === 12) hours = 0;
    }
    if (hours <= 23 && minutes <= 59) {
      return { minutes: hours * 60 + minutes, span: clock[0] };
    }
  }

  // 9am / 9 pm
  const meridiem = clause.match(/\b(\d{1,2})\s*(am|pm)\b/i);
  if (meridiem) {
    let hours = Number(meridiem[1]);
    if (/pm/i.test(meridiem[2]!) && hours < 12) hours += 12;
    if (/am/i.test(meridiem[2]!) && hours === 12) hours = 0;
    if (hours <= 23) return { minutes: hours * 60, span: meridiem[0] };
  }

  // French "9h" / "à 9h" / "vers 9h"
  const french = clause.match(/\b(?:à|a|vers)?\s*(\d{1,2})\s*h(?:\s*(\d{2}))?\b/i);
  if (french) {
    const hours = Number(french[1]);
    const minutes = french[2] ? Number(french[2]) : 0;
    if (hours <= 23 && minutes <= 59) return { minutes: hours * 60 + minutes, span: french[0] };
  }

  // "at 9" / "around 9" / "by 9"
  const bare = clause.match(/\b(?:at|around|about|by|à|vers)\s+(\d{1,2})\b/i);
  if (bare) {
    let hours = Number(bare[1]);
    // Nobody schedules "at 4" for four in the morning. A bare hour in the small hours is read as
    // afternoon — unless the sentence says morning, in which case take it literally.
    const saysMorning = /\b(morning|matin)\b/i.test(clause);
    if (hours >= 1 && hours <= 6 && !saysMorning) hours += 12;
    if (hours <= 23) return { minutes: hours * 60, span: bare[0] };
  }

  // Spoken hours: "nine thirty", "half past six", "neuf heures et demie", "huit heures moins le quart".
  // People say times as words far more than they say "09:30", and a rules engine that only reads
  // digits would miss most of what is actually said.
  const HOUR_WORDS: Record<string, number> = {
    one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
    eleven: 11, twelve: 12,
    un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, sept: 7, huit: 8, neuf: 9, dix: 10,
    onze: 11, douze: 12,
  };
  const HOUR_WORD_PATTERN = 'one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|une?|deux|trois|quatre|cinq|sept|huit|neuf|dix|onze|douze';

  const halfPast = clause.match(new RegExp(`\\bhalf\\s+past\\s+(${HOUR_WORD_PATTERN})\\b`, 'i'));
  if (halfPast) {
    const hours = HOUR_WORDS[halfPast[1]!.toLowerCase()];
    if (hours) return { minutes: hours * 60 + 30, span: halfPast[0] };
  }

  const spoken = clause.match(
    new RegExp(
      `\\b(${HOUR_WORD_PATTERN})\\s*(?:o'clock|heures?|h)?\\s*(thirty|fifteen|forty[- ]five|et\\s+demie?|et\\s+quart|moins\\s+le\\s+quart)?\\b`,
      'i',
    ),
  );
  if (spoken) {
    const hours = HOUR_WORDS[spoken[1]!.toLowerCase()];
    const tail = (spoken[2] ?? '').toLowerCase().replace(/\s+/g, ' ');

    if (hours) {
      if (tail.startsWith('moins le quart')) {
        return { minutes: ((hours + 23) % 24) * 60 + 45, span: spoken[0] };
      }
      const minutePart = tail.startsWith('thirty') || tail.includes('demie')
        ? 30
        : tail.startsWith('fifteen') || tail.includes('quart')
          ? 15
          : tail.startsWith('forty')
            ? 45
            : 0;

      // Only treat a bare hour word as a time when something marks it as one, so "one more thing"
      // is not read as 01:00.
      const marked = minutePart > 0 || /o'clock|heures?|h\b/i.test(spoken[0]!);
      if (marked) {
        // Same reading as the digits path: "six thirty" said in a day plan means 18:30, unless the
        // sentence names the morning.
        let resolved = hours;
        const saysMorning = /\b(morning|matin)\b/i.test(clause);
        if (hours >= 1 && hours <= 6 && !saysMorning) resolved += 12;
        return { minutes: resolved * 60 + minutePart, span: spoken[0] };
      }
    }
  }

  // named moments, longest first so "after lunch" beats "lunch"
  const named = Object.keys(TIME_WORDS)
    .sort((a, b) => b.length - a.length)
    .find((word) => new RegExp(`\\b${word}\\b`, 'i').test(clause));
  if (named) return { minutes: TIME_WORDS[named]!, span: named };

  return null;
}

function findDuration(clause: string): { minutes: number; span: string } | null {
  const half = clause.match(/\b(?:half an hour|une demi-heure|demi-heure)\b/i);
  if (half) return { minutes: 30, span: half[0] };

  // 1h30 / 2h / 90 min / 45 minutes / une heure / deux heures
  const hoursMinutes = clause.match(/\b(\d{1,2})\s*h\s*(\d{2})\b/i);
  if (hoursMinutes) {
    return { minutes: Number(hoursMinutes[1]) * 60 + Number(hoursMinutes[2]), span: hoursMinutes[0] };
  }

  const counted = clause.match(
    /\b(\d{1,3}|a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|un|une|deux|trois|quatre|cinq|sept|huit|neuf|dix|onze|douze)\s*(minutes?|mins?|hours?|hrs?|heures?|h)\b/i,
  );
  if (counted) {
    const raw = counted[1]!.toLowerCase();
    const value = NUMBER_WORDS[raw] ?? Number(raw);
    if (Number.isFinite(value)) {
      const unit = counted[2]!.toLowerCase();
      const perUnit = unit.startsWith('h') ? 60 : 1;
      return { minutes: Math.round(value * perUnit), span: counted[0] };
    }
  }

  return null;
}

function findAmount(clause: string): { amount: number; currency: string; span: string } | null {
  const symbol = clause.match(/([$€£])\s?(\d+(?:[.,]\d{1,2})?)/);
  if (symbol) {
    return {
      amount: Number(symbol[2]!.replace(',', '.')),
      currency: CURRENCY_SYMBOLS[symbol[1]!]!,
      span: symbol[0],
    };
  }

  const worded = clause.match(
    /\b(\d+(?:[.,]\d{1,2})?)\s*(dollars?|euros?|pounds?|cedis?|usd|eur|gbp|ghs)\b/i,
  );
  if (worded) {
    return {
      amount: Number(worded[1]!.replace(',', '.')),
      currency: CURRENCY_WORDS[worded[2]!.toLowerCase()]!,
      span: worded[0],
    };
  }

  return null;
}

function classify(clause: string): { kind: ItemKind; confident: boolean } {
  const lowered = clause.toLowerCase();
  for (const rule of KIND_RULES) {
    if (rule.words.some((word) => new RegExp(`\\b${word}`, 'i').test(lowered))) {
      return { kind: rule.kind, confident: true };
    }
  }
  return { kind: 'note', confident: false };
}

/** Language that marks an unfinished thing: the sentence is about work, not only about a mood. */
const ACTION_CUE =
  /\b(?:still need|needs?|have to|has to|should|must|ought to|to do|due|unpaid|remind me|don't forget|remember to|rappelle|n'oublie pas|il faut)\b/i;

function cleanTitle(clause: string, spans: string[]): string {
  let title = clause;
  for (const span of spans) {
    if (span) title = title.replace(span, ' ');
  }
  title = title.replace(/\s+/g, ' ').trim();
  title = title.replace(/^(?:for|pendant|during|at|à|a|on|le|la|the)\s+/i, '').trim();

  const lowered = title.toLowerCase();
  for (const prefix of FILLER_PREFIXES) {
    if (lowered.startsWith(`${prefix} `)) {
      title = title.slice(prefix.length).trim();
      break;
    }
  }

  title = title.replace(/^[,;:\-–—\s]+/, '').replace(/[,;:]+$/, '').trim();
  if (!title) return '';
  return title.charAt(0).toUpperCase() + title.slice(1);
}

export function createBasicEngine(): AIEngine {
  return {
    id: 'basic',

    async organise(input: OrganiseInput): Promise<OrganiseResult> {
      const items: OrganiseItem[] = [];

      for (const clause of splitClauses(input.text)) {
        const time = findTime(clause);
        const duration = findDuration(clause);
        const money = findAmount(clause);
        const { kind, confident } = classify(clause);

        const title = cleanTitle(clause, [time?.span ?? '', duration?.span ?? '', money?.span ?? '']);
        if (title.length < 3) continue;

        /*
         * The task rule, applied where tasks are made.
         *
         * A task must be an achievable action, short enough to read in two lines. If the sentence cannot be
         * reduced to one, it is NOT a task - it becomes a note, which is what it actually was. Shipping the
         * reflection as a task would put work on the list that nobody can tick off.
         */
        let finalKind: ItemKind = money ? 'expense' : kind;
        let finalTitle = title;

        /*
         * A reflection can still contain work. "the two hooks that still need words" is a thought in form and
         * a task in fact; the words "still need", "have to", "should" are the tell. Only then is an embedded
         * action promoted, so a plain reflection does not become a to-do list of feelings.
         */
        if (finalKind !== 'task' && finalKind !== 'dream' && finalKind !== 'win' && finalKind !== 'expense') {
          if (ACTION_CUE.test(clause)) {
            const action = toActionTitle(clause);
            if (action) {
              finalKind = 'task';
              finalTitle = action;
            }
          }
        }

        if (finalKind === 'task' && !qualifiesAsTask(title)) {
          const action = toActionTitle(clause);
          if (action) {
            finalTitle = action;
          } else {
            finalKind = 'note';
          }
        }

        let confidence = 0.55;
        if (time) confidence += 0.2;
        if (confident) confidence += 0.1;
        if (duration) confidence += 0.05;
        if (title.length < 8) confidence -= 0.1;

        items.push({
          kind: finalKind,
          title: finalTitle.slice(0, 200),
          start: time?.minutes ?? null,
          duration_min: duration?.minutes ?? null,
          amount: money?.amount ?? null,
          currency: money?.currency ?? null,
          // A reminder is a task someone asked to be reminded of: the tag keeps that promise explicit.
          tags: isReminder(clause) ? ['reminder'] : [],
          confidence: Math.max(0.2, Math.min(0.95, Number(confidence.toFixed(2)))),
          source_span: clause.slice(0, 2000),
        });
      }

      const lowered = input.text.toLowerCase();
      const mood_words = MOOD_WORDS.filter((word) => lowered.includes(word)).slice(0, 5);

      return {
        items,
        mood_words,
        summary: '',
        engine: 'basic',
      };
    },
  };
}