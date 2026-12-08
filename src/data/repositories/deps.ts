import type { RepoDeps } from '../records';

/**
 * Injected dependencies, so tests get deterministic ids and timestamps without stubbing
 * modules. `crypto.randomUUID` exists on Node and in modern Hermes; the fallback is for the
 * platforms that lack it and is not meant to be cryptographic.
 */
export const defaultDeps: RepoDeps = {
  now: () => Date.now(),
  newId: () => {
    const globalCrypto = globalThis.crypto as { randomUUID?: () => string } | undefined;
    if (typeof globalCrypto?.randomUUID === 'function') return globalCrypto.randomUUID();
    return `id-${Math.random().toString(36).slice(2)}-${Date.now().toString(36)}`;
  },
};
