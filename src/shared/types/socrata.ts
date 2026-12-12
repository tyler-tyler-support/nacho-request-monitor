/**
 * Socrata Case Types
 * For fetching case data from informatics.data.socrata.com via SODA API
 */

export interface SocrataCase {
  caseId: string;
  caseNumber: string;
  title: string;
  status: string;
  priority: string | null;
  assignee: string | null;
  customer: string | null;
  product: string | null;
  createdDate: string;
  createdTimestamp: number;
  modifiedDate: string;
  modifiedTimestamp: number;
  url: string;
  lastScraped: number;
}

export interface SocrataCaseSettings {
  enabled: boolean;
  refreshInterval: number; // minutes
  apiEndpoint: string;
  lastFetch?: number;
  lastError?: string;
  lastErrorTime?: number;
}

export const DEFAULT_SOCRATA_SETTINGS: SocrataCaseSettings = {
  enabled: false,
  refreshInterval: 15,
  apiEndpoint: 'https://informatics.data.socrata.com/resource/83s7-gkvh.json',
};

/**
 * Raw API response from Socrata SODA API
 * Based on actual field names from informatics.data.socrata.com/resource/83s7-gkvh.json
 */
export interface SocrataApiRow {
  // Primary fields (actual API field names)
  id?: string; // System ID
  tyl_id?: string; // Case ID
  tyl_name?: string; // Case name
  title?: string; // Case title
  statuscode?: string; // Case status
  prioritycode?: string; // Case priority
  owneridname?: string; // Assigned to
  customeridname?: string; // Customer name
  primary_contact_organization_name?: string; // Alternative customer name
  tyl_productmoduleproductidname?: string; // Product module
  tyl_productsuiteproductidname?: string; // Product suite
  case_created_on?: string; // Created date
  modifiedon?: string; // Modified date

  // Legacy/alternative field names (for backwards compatibility)
  case_id?: string;
  case_number?: string;
  casenumber?: string;
  case_title?: string;
  subject?: string;
  status?: string;
  priority?: string;
  assigned_to?: string;
  assignee?: string;
  ownerid?: string;
  customer?: string;
  customer_name?: string;
  product?: string;
  category?: string;
  created_date?: string;
  createdon?: string;
  modified_date?: string;

  [key: string]: any; // Allow for unknown fields
}
