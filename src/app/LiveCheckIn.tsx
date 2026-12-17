import { useMemo } from 'react';

import type { CheckInCommands as CheckCommands } from '../contracts/checkin';
import type { CheckInType, ScreenState } from '../contracts/common';
import { checkinReady } from '../contracts/fixtures/checkin';
import { useCheckIn } from '../features/checkin/useCheckIn';
import { CheckInSheet } from '../ui/screens/CheckInSheet';
import type { AssembledDeps } from './assemble';

/**
 * The check-in sheet, wired to the real graph.
 *
 * The sheet is the app's front door: recording, transcription and organising happen here. Two things about
 * its shape are deliberate:
 *
 * - **The graph arrives as a prop.** Calling `useRuntime` here dragged the native audio driver in behind
 *   it, which made this file impossible to import in the test renderer — and with it every navigation test.
 * - **A null graph still draws the sheet.** If the database cannot be opened, the user sees the sheet and
 *   the reason, not an empty screen. The commands are no-ops, named as such so the degraded path reads as
 *   one in review.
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
  deps,
  error,
  onClosed,
}: {
  type: CheckInType;
  state: ScreenState;
  deps: AssembledDeps | null;
  /** Why there is no graph, when there isn't one. */
  error?: string | null;
  /** Called when the sheet dismisses itself, so whoever mounted it can take it off screen. */
  onClosed?: () => void;
}) {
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

  return <LiveCheckInBody type={type} state={state} deps={deps} onClosed={onClosed} />;
}

/** Split so the hook is never called conditionally. */
function LiveCheckInBody({
  type,
  state,
  deps,
  onClosed,
}: {
  type: CheckInType;
  state: ScreenState;
  deps: AssembledDeps;
  onClosed?: () => void;
}) {
  const { vm, commands } = useCheckIn(deps.checkIn(type));

  // Dismissal belongs to the sheet; leaving the screen belongs to the navigation. Wrapping the one command
  // keeps that boundary in a single place instead of the shell watching phases for a hint.
  const withClose = useMemo(
    () => ({
      ...commands,
      dismiss: () => {
        commands.dismiss();
        onClosed?.();
      },
    }),
    [commands, onClosed],
  );

  return <CheckInSheet vm={vm} state={state} commands={withClose} visible />;
}
