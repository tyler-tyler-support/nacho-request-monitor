import type { LogEntry } from '@shared/types';

export const BADGE_COLOR = '#dc2626';
export const MAX_BADGE = 999;

/** Errors (status >= 400, same as the Errors tab) newer than the last time the host's logs were viewed. */
export function countUnseenErrors(logs: LogEntry[], lastSeen: number): number {
  return logs.filter((log) => log.status >= 400 && log.ts > lastSeen).length;
}

/** Badge label for a count: empty at 0, capped so it fits the icon. */
export function badgeText(count: number): string {
  if (count <= 0) return '';
  return count > MAX_BADGE ? `${MAX_BADGE}+` : String(count);
}

export interface BadgeDeps {
  getLogs(domain: string): Promise<LogEntry[]>;
  /** Epoch ms when the popup last showed this host's logs (0 = never). */
  getLastSeen(domain: string): Promise<number>;
  isDenylisted(domain: string): Promise<boolean>;
}

/** Badge text for the tab whose page is on `domain` (empty for no host, ignored hosts, or nothing unseen). */
export async function badgeTextForDomain(domain: string | undefined, deps: BadgeDeps): Promise<string> {
  if (!domain) return '';
  if (await deps.isDenylisted(domain)) return '';
  const [logs, lastSeen] = await Promise.all([deps.getLogs(domain), deps.getLastSeen(domain)]);
  return badgeText(countUnseenErrors(logs, lastSeen));
}
