type BackHandler = () => boolean;

const handlers: BackHandler[] = [];

/**
 * Registers a LIFO back-button handler (e.g., modal/tutorial dismissal).
 * Returns an unregister cleanup function.
 */
export function pushBackHandler(handler: BackHandler): () => void {
  handlers.push(handler);
  return () => {
    const idx = handlers.lastIndexOf(handler);
    if (idx !== -1) {
      handlers.splice(idx, 1);
    }
  };
}

/**
 * Invokes the topmost registered back handler.
 * Returns true if a handler consumed the back action.
 */
export function runTopBackHandler(): boolean {
  for (let i = handlers.length - 1; i >= 0; i -= 1) {
    if (handlers[i]()) {
      return true;
    }
  }
  return false;
}
