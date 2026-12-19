/** How long a removal can be taken back before it is sent. */
export const UNDO_WINDOW = 5000;

export interface PendingRemoval {
  /** Sends it; `keepalive` when the page is going away, so the request outlives it. */
  send: (keepalive: boolean) => void;
  /** Puts back what the page showed before. Nothing was sent. */
  restore: () => void;
}

interface Entry extends PendingRemoval {
  timer: ReturnType<typeof setTimeout>;
}

let pending: Entry | null = null;

const onHidden = () => {
  if (document.visibilityState === 'hidden') sendRemovalNow(true);
};
const onLeave = () => sendRemovalNow(true);

const watchPage = (on: boolean) => {
  const method = on ? 'addEventListener' : 'removeEventListener';
  window[method]('pagehide', onLeave);
  document[method]('visibilitychange', onHidden);
};

const settle = (entry: Entry) => {
  if (pending !== entry) return false;
  clearTimeout(entry.timer);
  pending = null;
  watchPage(false);
  return true;
};

/** Sends the removal waiting to be taken back, at once. Nothing happens when none is waiting. */
export function sendRemovalNow(keepalive = false) {
  const entry = pending;
  if (entry && settle(entry)) entry.send(keepalive);
}

/**
 * Holds a removal for `wait` milliseconds, then sends it. While it waits it can be taken back: the returned function
 * restores the page and nothing is sent. Leaving or hiding the page sends it at once, with `keepalive`. A second
 * removal sends the first one straight away, so only one is ever waiting.
 */
export function holdRemoval(removal: PendingRemoval, wait = UNDO_WINDOW) {
  sendRemovalNow();
  const entry: Entry = { ...removal, timer: setTimeout(() => sendRemovalNow(), wait) };
  pending = entry;
  watchPage(true);
  return () => {
    if (settle(entry)) entry.restore();
  };
}
