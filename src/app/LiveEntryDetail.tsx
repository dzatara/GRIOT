import type { EntryPlayer } from '../audio/player';
import type { ScreenState } from '../contracts/common';
import { useEntryDetail } from '../features/entryDetail/useEntryDetail';
import { entryToText, shareEntry } from '../features/export/entryShare';
import { EntryDetailScreen } from '../ui/screens/EntryDetail';
import type { AssembledDeps } from './assemble';

/**
 * The bridge from the entry screen to the attach pipeline. The picker and the file system live behind this
 * call so the hook above never imports them, exactly as the audio player is handled.
 */
function attachPortsFor(deps: AssembledDeps) {
  return {
    attach: (entryId: string, source: 'library' | 'camera') => deps.entryDetail.addPhoto(entryId, source),
  };
}

/**
 * One entry, live: the detail screen with a real read, a real player and a real share behind it.
 *
 * The screen stays a function of what it is given. This wrapper is the only place that knows about playback
 * and the share sheet, so the hook underneath never imports the native audio module and can be tested
 * against a database alone.
 */

const READY: ScreenState = { status: 'ready' };

/** Nothing to play with: used when the shell has no native player to hand (tests, degraded boot). */
const SILENT: EntryPlayer = { play: () => {}, pause: () => {}, stop: () => {} };

export function LiveEntryDetail({
  entryId,
  deps,
  onBack,
  player = SILENT,
}: {
  entryId: string;
  deps: AssembledDeps;
  onBack: () => void;
  /**
   * Created by whoever owns the native layer. Passing it in keeps `expo-audio` out of this module's imports:
   * Root imports this file, and every test imports Root.
   */
  player?: EntryPlayer;
}) {

  const { vm, commands } = useEntryDetail({
    entries: deps.entryDetail.entries,
    items: deps.entryDetail.items,
    days: deps.entryDetail.days,
    media: deps.entryDetail.media,
    attachPhoto: (entryId, source) => attachPortsFor(deps).attach(entryId, source),
    mediaUri: deps.entryDetail.mediaUri,
    t: deps.entryDetail.t,
    locale: deps.entryDetail.locale,
    entryId,
    play: (uri) => player.play(uri),
    pause: () => player.pause(),
    exportEntry: (entry, items) => {
      const title = deps.entryDetail.t(`checkin.${entry.type}.title`);
      void shareEntry(entryToText(entry, items, title));
    },
    onRemoved: onBack,
  });

  return <EntryDetailScreen vm={vm} state={READY} commands={commands} />;
}
