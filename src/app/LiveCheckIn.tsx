import type { CheckInCommands as CheckCommands } from '../contracts/checkin';
import type { CheckInType, ScreenState } from '../contracts/common';
import { checkinReady } from '../contracts/fixtures/checkin';
import { useCheckIn } from '../features/checkin/useCheckIn';
import { CheckInSheet } from '../ui/screens/CheckInSheet';
import { useRuntime } from './useRuntime';

/**
 * The check-in sheet, wired to the real graph.
 *
 * The sheet is the app's front door: it is where recording, transcription and organising actually
 * happen. Until T27 it rendered a fixture with no-op commands, which meant the most important flow in
 * the product had never executed a single query.
 *
 * When the runtime cannot boot, the sheet still draws from the fixture in its error state - the user
 * sees the problem rather than an empty screen.
 */
/**
 * The do-nothing commands used only when the database could not be opened. Named rather than inline so
 * it is obvious in review that this is a degraded path, not an implementation.
 */
const COMMAND_NAMES: (keyof CheckCommands)[] = [
  'startRecording',
  'stopRecording',
  'pauseRecording',
  'resumeRecording',
  'typeInstead',
  'save',
  'openFullReview',
  'dismiss',
  'resumeDraft',
];
const NO_COMMANDS = Object.fromEntries(COMMAND_NAMES.map((name) => [name, () => {}])) as unknown as CheckCommands;

export function LiveCheckIn({
  type,
  state,
}: {
  type: CheckInType;
  state: ScreenState;
}) {
  const { deps, error } = useRuntime();

  if (!deps) {
    return (
      <CheckInSheet
        vm={checkinReady}
        state={error ? { status: 'error', errorMessage: error } : state}
        commands={NO_COMMANDS}
        visible
      />
    );
  }

  return <LiveCheckInBody type={type} state={state} deps={deps} />;
}

/** Split so the hook is never called conditionally. */
function LiveCheckInBody({
  type,
  state,
  deps,
}: {
  type: CheckInType;
  state: ScreenState;
  deps: NonNullable<ReturnType<typeof useRuntime>['deps']>;
}) {
  const { vm, commands } = useCheckIn(deps.checkIn(type));
  return <CheckInSheet vm={vm} state={state} commands={commands} visible />;
}
