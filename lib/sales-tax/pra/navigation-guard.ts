/**
 * PRA history-navigation protection.
 *
 * Chromium browsers expose the Navigation API, which can cancel a
 * same-document back/forward traversal *before* the app unmounts. Firefox
 * and Safari do not. For those, this module installs a same-URL history
 * sentinel on mount: the first back/forward pop lands on the original entry
 * (same URL, same document, component still mounted), where the pop is
 * intercepted *after* the URL is still the PRA route, so no unsaved state has
 * been destroyed yet.
 *
 * Behaviour on a pop:
 *  - shouldBlock() === true  -> the pop is cancelled by pushing the sentinel
 *    again (synchronous, no extra popstate, so rapid repeat presses cannot
 *    race). The user stays on the PRA route with their work intact. Callers
 *    are expected to have shown their own confirmation inside shouldBlock();
 *    an in-flight operation must return true *without* offering a choice.
 *  - shouldBlock() === false -> the traversal is completed with history.back()
 *    so a clean back press leaves normally. One pass-through flag swallows the
 *    popstate that this completion fires.
 *
 * Cross-document departures (refresh, tab close, external links) are not
 * covered here; callers keep their beforeunload and link-capture guards.
 *
 * Limitation: the fallback cannot reliably cancel a multi-entry history jump
 * before an application router unmounts the form. Save work frequently; this
 * is not a guarantee against data loss. See the real-browser regression test.
 */

export function hasNavigationApi(): boolean {
  if (typeof window === "undefined") return false;
  const navigation = (window as Window & { navigation?: EventTarget }).navigation;
  return Boolean(navigation && typeof navigation.addEventListener === "function");
}

export function installPraHistoryGuard(shouldBlock: () => boolean): () => void {
  if (typeof window === "undefined") return () => {};
  const navigation = (window as Window & { navigation?: EventTarget }).navigation;

  if (navigation && typeof navigation.addEventListener === "function") {
    const guardHistory = (raw: Event) => {
      const event = raw as Event & {
        navigationType?: string;
        destination?: { sameDocument?: boolean };
      };
      if (event.navigationType !== "traverse") return;
      if (!event.destination?.sameDocument || !event.cancelable) return;
      if (shouldBlock()) event.preventDefault();
    };
    navigation.addEventListener("navigate", guardHistory);
    return () => navigation.removeEventListener("navigate", guardHistory);
  }

  // Fallback for browsers without the Navigation API (Firefox, Safari).
  const sentinel = { praHistoryGuard: true };
  let originalUrl: string;
  try {
    originalUrl = window.location.href;
    window.history.pushState(sentinel, "", originalUrl);
  } catch {
    // History is unavailable (sandboxed frame, opaque origin). Same-document
    // traversal cannot be intercepted; the caller's beforeunload and link
    // guards still cover cross-document departures.
    return () => {};
  }

  let passThrough = false;
  const onPopState = () => {
    if (passThrough) {
      passThrough = false;
      return;
    }
    if (shouldBlock()) {
      // Stay on the PRA route. pushState is synchronous and fires no
      // popstate, so repeated back presses each get their own decision.
      try {
        window.history.pushState(sentinel, "", originalUrl);
      } catch {
        // Cannot restore the sentinel; nothing further is safe to do here.
      }
      return;
    }
    // Clean (or the caller confirmed the discard): finish leaving. The pop
    // only moved from the sentinel to the same-URL original entry, so one
    // more back step reaches the real previous page.
    passThrough = true;
    try {
      window.history.back();
    } catch {
      passThrough = false;
      return;
    }
    // When there is no earlier entry, back() fires no popstate and the flag
    // would otherwise swallow the owner's next press. Clear it once the
    // browser has had its chance to deliver the event.
    setTimeout(() => { passThrough = false; }, 0);
  };

  window.addEventListener("popstate", onPopState);
  return () => window.removeEventListener("popstate", onPopState);
}
