export interface CaseData {
  caseId: string;
  title: string;
  status: string | null;
  priority: string | null;
  modifiedBy: string | null;
  product: string | null;
  createdOn: string | null;
  createdOnTimestamp?: number;
  url: string;
  lastScraped: number;
  lastVisited?: number | null;
  assignedTo?: string | null;
  /** Customer/organization name — populated when this case is enriched from the Socrata SODA feed */
  customer?: string | null;
}

export type CaseSortBy = 'none' | 'status' | 'priority' | 'modifiedBy';

export const DEFAULT_STATUS_ORDER = ['Active', 'In Progress', 'Pending', 'Resolved', 'Closed'];
export const DEFAULT_PRIORITY_ORDER = ['High', 'Normal', 'Low'];
