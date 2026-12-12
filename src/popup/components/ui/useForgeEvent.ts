import { useEffect, useRef } from 'react';

/** Subscribe to a (custom) DOM event on a ref'd element; always calls the latest handler. */
export function useForgeEvent<T extends HTMLElement>(
  ref: React.RefObject<T>,
  eventName: string,
  handler: ((e: Event) => void) | undefined
): void {
  const latest = useRef(handler);
  latest.current = handler;
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const listener = (e: Event) => latest.current?.(e);
    el.addEventListener(eventName, listener);
    return () => el.removeEventListener(eventName, listener);
  }, [ref, eventName]);
}
