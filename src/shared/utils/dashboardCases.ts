import type { SocrataCase } from '../types/socrata';

/** The minimal shape the Dashboard needs from any case. */
export interface DashboardCase {
  /** Unique id, e.g. `crm:<caseId>`. */
  id: string;
  status: string;
  assignee: string | null;
  createdTimestamp: number;
}

/** A case is closed only when its status is "Closed". */
export function isClosedStatus(status: string | null | undefined): boolean {
  return (status?.toLowerCase() ?? '') === 'closed';
}

/** Maps the Socrata case feed to the shape the Dashboard counts and charts. */
export function buildDashboardCases({ socrata }: { socrata: SocrataCase[] }): DashboardCase[] {
  return socrata.map((c) => ({
    id: `crm:${c.caseId}`,
    status: c.status,
    assignee: c.assignee,
    createdTimestamp: c.createdTimestamp,
  }));
}
