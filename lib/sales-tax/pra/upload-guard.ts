/**
 * Process-local fail-fast cap for PRA preparation uploads. This limits how
 * many requests can hold complete file buffers at once; it is not a distributed
 * limiter or a substitute for request-size limits.
 */
const MAX_ACTIVE = 2;
type GuardState = { active: number };
const key = Symbol.for("taxrocket.pra.preparation-upload-guard.v1");
const store = globalThis as unknown as { [key: symbol]: GuardState | undefined };
const state = store[key] ?? (store[key] = { active: 0 });

export function tryAcquirePraPreparationUpload(): (() => void) | null {
  if (state.active >= MAX_ACTIVE) return null;
  state.active += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    state.active -= 1;
  };
}
