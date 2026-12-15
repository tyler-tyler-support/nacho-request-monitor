// Pushes the Socrata login (Cookie header) to the local Socrata Toolbox portal.
// Never throws, never logs or persists the cookie.

export const TOOLBOX_ORIGIN = 'http://127.0.0.1:5173';
export const TOOLBOX_SESSION_URL = `${TOOLBOX_ORIGIN}/api/session/extension`;
export const MAX_COOKIE_LENGTH = 16000;
export const BRIDGE_STORAGE_KEY = 'bridgeToToolbox';

export interface ToolboxBridgeDeps {
  fetchFn: (url: string, init: RequestInit) => Promise<unknown>;
  isEnabled: () => boolean | Promise<boolean>;
}

export function hasFrontendSession(cookieHeader: string): boolean {
  return cookieHeader.split(';').some((pair) => pair.trim().split('=')[0] === '_frontend_session');
}

export function createToolboxBridge({ fetchFn, isEnabled }: ToolboxBridgeDeps) {
  // hostname -> last pushed cookie header
  const lastPushed = new Map<string, string>();

  async function push(hostname: string, cookieHeader: string): Promise<void> {
    try {
      if (!cookieHeader || cookieHeader.length > MAX_COOKIE_LENGTH) return;
      if (!hasFrontendSession(cookieHeader)) return;
      if (lastPushed.get(hostname) === cookieHeader) return;
      if (!(await isEnabled())) return;
      // Set before the request so concurrent page requests don't double-push
      lastPushed.set(hostname, cookieHeader);
      try {
        await fetchFn(TOOLBOX_SESSION_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Toolbox-Extension': '1' },
          body: JSON.stringify({ domain: hostname, cookie: cookieHeader }),
        });
      } catch {
        lastPushed.delete(hostname); // portal not running: retry on next request
      }
    } catch {
      // swallow: bridge must never affect request monitoring
    }
  }

  return { push };
}
