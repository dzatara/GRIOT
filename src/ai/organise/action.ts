/**
 * The task rule.
 *
 * A task must be an achievable action, short enough to read in two lines. A sentence of reflection is not a
 * task: "Late night note before bed, thinking about the studio session tomorrow and the two hooks that still
 * need words on them" describes a state of mind, and the action hiding in it is "add words to hooks".
 *
 * Everything here is deterministic. No model is consulted, because a rule that only holds when the network
 * and a provider behave is not a rule — it is a hope. When the rules cannot turn a sentence into an action,
 * the answer is NO TASK: the sentence stays in the entry as a note, which is honest, instead of becoming a
 * task nobody can do.
 */

/** The verbs whose bare form is an achievable action. Lowercase, base form only. */
const ACTION_VERBS = [
  'add', 'ask', 'book', 'buy', 'call', 'cancel', 'check', 'choose', 'clean', 'collect', 'confirm',
  'contact', 'cut', 'decide', 'delete', 'draft', 'edit', 'email', 'export', 'find', 'finish', 'fix',
  'follow', 'gather', 'get', 'give', 'hand', 'install', 'invoice', 'keep', 'leave', 'listen', 'look',
  'make', 'measure', 'meet', 'message', 'move', 'order', 'organise', 'organize', 'pay', 'plan', 'post',
  'prepare', 'print', 'print', 'publish', 'read', 'record', 'renew', 'repair', 'reply', 'replace',
  'research', 'review', 'save', 'schedule', 'send', 'set', 'share', 'sign', 'sort', 'start', 'stop',
  'submit', 'take', 'test', 'text', 'trim', 'update', 'upload', 'visit', 'wake', 'write',
] as const;

/** Two lines of body text at the row's width, kept as a character and word budget. */
export const TASK_MAX_CHARS = 60;
export const TASK_MAX_WORDS = 9;

/** Narrative openings that carry no action, stripped before looking for the verb. */
const LEADING_NOISE = [
  /^\s*(?:late\s+night|early\s+morning|evening|morning|tonight|today|tomorrow)\s+(?:note|thought|reflection)s?\b[,:;-]?\s*/i,
  /^\s*(?:just\s+)?(?:a\s+)?(?:quick\s+)?(?:note|thought|reflection)s?\b[,:;-]?\s*/i,
  /^\s*(?:i\s+)?(?:need|want|have|ought|should|must|would like)\s+to\s+/i,
  /^\s*(?:remind\s+me|remember|don'?t\s+forget|make\s+sure)\s+to\s+/i,
  /^\s*(?:also|then|and|so|but|because|plus)\b[,:;-]?\s*/i,
];

/** Where a clause stops being the action and becomes commentary. */
const TRAILING_NOISE = [
  /\s*,?\s*\bthinking about\b.*$/i,
  /\s*,?\s*\bwondering\b.*$/i,
  /\s*,?\s*\bwhich\b.*$/i,
  /\s*,?\s*\bbecause\b.*$/i,
  /\s*,?\s*\bso that\b.*$/i,
  /\s*,?\s*\bso tomorrow\b.*$/i,
  /\s*,?\s*\band then\b.*$/i,
  /\s*,?\s*\band maybe\b.*$/i,
  /\s*,?\s*\band also\b.*$/i,
  /\s*,?\s*\bif\b.*$/i,
];

/**
 * Sentences whose shape names an action without an imperative verb. Each rule reads the sentence and
 * produces an instruction, which is a rewrite rather than a substring: "the two hooks still need words"
 * becomes "add words to hooks".
 */
const REWRITES: { match: RegExp; build: (groups: string[]) => string }[] = [
  {
    // "the two hooks still need words" / "the deck needs a second pass"
    match: /\b(?:the\s+)?([\w' -]{2,40}?)\s+(?:still\s+)?(?:needs?|is missing)\s+(\w[\w' -]{1,24})/i,
    build: ([subject, missing]) => `add ${shortObject(missing!)} to ${shortObject(subject!)}`,
  },
  {
    // "I have to follow up with Kofi"
    match: /\bfollow\s+up\s+(?:with\s+)?(.+)$/i,
    build: ([who]) => `follow up with ${shortObject(who!)}`,
  },
  {
    // "the invoice is still unpaid"
    match: /\bthe\s+([\w' -]{2,30}?)\s+is\s+still\s+(\w+)/i,
    build: ([subject, state]) => `${state === 'unpaid' ? 'pay' : 'finish'} ${shortObject(subject!)}`,
  },
];

/** Keeps an object short: articles and numbers out, at most four words. */
/** Fragments that hang off an object and carry no meaning for the task. */
const OBJECT_FILLER = /\s+(?:on them|on it|from it|in them|still|now|again)$/i;

function shortObject(text: string) {
  return cleanupSubjectAndObject(text);
}

function cleanupSubjectAndObject(text: string) {
  const step1 = text.replace(/[.?!,;]+$/, '').trim();
  const step2 = step1.replace(OBJECT_FILLER, '').trim();
  return shortObjectOnly(step2);
}

function shortObjectOnly(text: string): string {
  const cleaned = text
    .replace(/^(?:the|a|an|my|our|your|this|that|two|three|four|five)\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim()
    // A trailing conjunction or filler is not part of the object.
    .replace(/\s+(?:and|but|so|that|which)$/i, '')
    .trim();
  return cleaned.split(' ').slice(0, 4).join(' ');
}

function stripLeading(clause: string): string {
  let text = clause.trim();
  let changed = true;
  while (changed) {
    changed = false;
    for (const pattern of LEADING_NOISE) {
      const next = text.replace(pattern, '');
      if (next !== text) {
        text = next.trim();
        changed = true;
      }
    }
  }
  return text.replace(/\s+/g, ' ').replace(/[.,;]+$/, '').trim();
}

function stripTrailing(clause: string): string {
  let text = clause;
  for (const pattern of TRAILING_NOISE) text = text.replace(pattern, '');
  return text.replace(/\s+/g, ' ').replace(/[.,;]+$/, '').trim();
}

/**
 * The places an action can hide inside one clause: the clause itself, and whatever a reflection clause is
 * about. "thinking about the hooks that still need words" keeps the action in its object.
 */
function candidatesOf(text: string): string[] {
  // Most specific first: the tail after a conjunction, then what a reflection clause is about, then the whole
  // clause. "…and the two hooks that still need words" is the only part of that sentence that names a subject.
  const found: string[] = [];
  const lastClause = text.split(/\s+(?:and|but|so)\s+/i).pop();
  if (lastClause && lastClause !== text) found.push(lastClause);
  const about = /\b(?:thinking about|thinking of|wondering about|noting that|about)\s+(.+)$/i.exec(text);
  if (about?.[1] && about[1] !== lastClause) found.push(about[1]);
  found.push(text);
  return found;
}

/** Words, ignoring punctuation, for the length budget. */
function wordCount(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

function startsWithActionVerb(text: string): boolean {
  const first = text.toLowerCase().split(/\s+/)[0]?.replace(/[^a-z]/g, '') ?? '';
  return (ACTION_VERBS as readonly string[]).includes(first);
}

/** Capitalise the first letter only: an action reads as a sentence, not a heading. */
function sentenceCase(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * Turns a clause into an action title, or null when it is not one.
 *
 * Order matters: a rewrite is tried first, because a sentence like "the hooks still need words" has an
 * action but no imperative verb, and trimming it would leave the wrong words.
 */
export function toActionTitle(clause: string): string | null {
  // A spoken sentence usually opens with narrative and puts the action in a later clause. Try each segment
  // and take the first that reads as an action, rather than trimming the whole sentence and hoping.
  const segments = clause
    .split(/[,;]/)
    .map((part) => stripLeading(part))
    .filter(Boolean);
  for (const segment of segments) {
    const title = actionFromSegment(segment);
    if (title) return title;
  }
  return actionFromSegment(stripLeading(clause));
}

function actionFromSegment(stripped: string): string | null {
  if (!stripped) return null;

  for (const candidate of candidatesOf(stripped)) {
    const leading = stripLeading(candidate);
    if (!leading) continue;

    // A rewrite first: "the hooks still need words" has an action but no imperative verb.
    for (const rule of REWRITES) {
      const found = rule.match.exec(leading);
      if (found) {
        const built = sentenceCase(rule.build(found.slice(1)));
        if (qualifiesAsTask(built)) return built;
      }
    }

    // Then a plain imperative, with the commentary after it cut away if it is too long.
    const trimmed = stripTrailing(leading);
    if (startsWithActionVerb(trimmed)) {
      if (qualifiesAsTask(trimmed)) return sentenceCase(trimmed);
      const short = sentenceCase(trimmed.split(/\s+/).slice(0, TASK_MAX_WORDS).join(' '));
      if (qualifiesAsTask(short)) return short;
    }

    // A subject before the verb: "we should send it".
    const embedded = /\b(?:i|we|you|he|she|they)\s+(?:should|need to|must|have to|will|shall|can)\s+([\w' -]+)$/i.exec(
      leading,
    );
    if (embedded?.[1]) {
      const built = sentenceCase(embedded[1].trim());
      if (qualifiesAsTask(built)) return built;
    }
  }

  return null;
}

/**
 * The rule itself, as a predicate: does this string read as an achievable action you could tick off?
 *
 * Length is checked in characters and words because "two lines" is a rendering detail; these two budgets are
 * a cheap, stable proxy that also holds on a narrow phone.
 */
export function qualifiesAsTask(title: string): boolean {
  const text = title.trim();
  if (!text) return false;
  if (text.length > TASK_MAX_CHARS) return false;
  if (wordCount(text) > TASK_MAX_WORDS) return false;
  if (!startsWithActionVerb(text)) return false;
  return true;
}
