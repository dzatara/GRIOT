import { useEffect, useState } from 'react';

import type { AssembledDeps } from './assemble';
import { bootRuntime } from './runtime';

/**
 * The graph, or null while it is being built.
 *
 * Booting happens in an effect rather than during render because it opens the database and runs
 * migrations - side effects that must not run twice under StrictMode, and must not run at all during
 * a render that React may throw away.
 *
 * A failure here is reported as null plus a reason, not thrown: a screen that cannot open its database
 * should still draw, so the user sees "something is wrong" instead of a blank window.
 */
export function useRuntime(): { deps: AssembledDeps | null; error: string | null } {
  const [deps, setDeps] = useState<AssembledDeps | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    try {
      setDeps(bootRuntime().deps);
    } catch (cause) {
      // A database that will not open is the loudest failure in the app and used to be the quietest
      // line in the log: the sheet degrades to no-op commands, every button stops responding, and
      // nothing says why. Name it.
      console.warn('runtime: boot failed', cause);
      setError(cause instanceof Error ? cause.message : 'Could not open the journal.');
    }
  }, []);

  return { deps, error };
}
