import type { CaseData } from '../types/cases';
import type { SocrataCase } from '../types/socrata';
import type { ZendeskTicket } from '../types/zendesk';

export type DashboardSource = 'crm' | 'zendesk';

/** The minimal shape the Dashboard needs from any case or ticket. */
export interface DashboardCase {
  /** Unique across sources, e.g. `crm:<caseId>` or `zendesk:<ticketId>`. */
  id: string;
  source: DashboardSource;
  status: string;
  assignee: string | null;
  createdTimestamp: number;
}

/** CRM cases are closed only when "Closed" (unchanged semantics); Zendesk tickets when closed or solved. */
export function isClosedStatus(source: DashboardSource, status: string | null | undefined): boolean {
  const value = status?.toLowerCase() ?? '';
  return source === 'zendesk' ? value === 'closed' || value === 'solved' : value === 'closed';
}

/**
 * Unifies the three data sources. A CRM case that is both in the Socrata feed and scraped from the CRM
 * is counted once, preferring the scraped data (fresher); the feed fills in what the scrape lacks.
 */
export function buildDashboardCases({
  socrata,
  dynamics,
  zendesk,
}: {
  socrata: SocrataCase[];
  dynamics: CaseData[];
  zendesk: ZendeskTicket[];
}): DashboardCase[] {
  const crm = new Map<string, DashboardCase>();

  for (const c of socrata) {
    crm.set(c.caseId, {
      id: `crm:${c.caseId}`,
      source: 'crm',
      status: c.status,
      assignee: c.assignee,
      createdTimestamp: c.createdTimestamp,
    });
  }

  for (const c of dynamics) {
    const fromFeed = crm.get(c.caseId);
    crm.set(c.caseId, {
      id: `crm:${c.caseId}`,
      source: 'crm',
      status: c.status ?? fromFeed?.status ?? '',
      assignee: c.assignedTo ?? c.modifiedBy ?? fromFeed?.assignee ?? null,
      createdTimestamp: c.createdOnTimestamp ?? fromFeed?.createdTimestamp ?? 0,
    });
  }

  const tickets: DashboardCase[] = zendesk.map((t) => ({
    id: `zendesk:${t.ticketId}`,
    source: 'zendesk',
    status: t.status,
    assignee: t.assignee || null,
    createdTimestamp: t.requestedTimestamp,
  }));

  return [...crm.values(), ...tickets];
}
