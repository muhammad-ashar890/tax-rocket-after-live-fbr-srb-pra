/**
 * Process-local, fail-fast cap for expensive SRB bank imports. This is not a
 * distributed limiter, a request-body limit or a parser sandbox. The slot is
 * held from before arrayBuffer/decompression until the import finishes.
 */
const MAX_ACTIVE = 2;
type GuardState = { active: number };
const key = Symbol.for("taxrocket.srb.bank-import-guard.v1");
const store = globalThis as unknown as { [key: symbol]: GuardState | undefined };
const state = store[key] ?? (store[key] = { active: 0 });

export function tryAcquireSrbBankImport(): (() => void) | null {
  if (state.active >= MAX_ACTIVE) return null;
  state.active++;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    state.active--;
  };
}
