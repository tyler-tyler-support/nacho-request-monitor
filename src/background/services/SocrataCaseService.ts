import type { SocrataCase, SocrataApiRow } from '@shared/types';

/**
 * Service for fetching case data from Socrata Informatics API
 */
export class SocrataCaseService {
  private apiEndpoint: string;

  constructor(apiEndpoint: string = 'https://informatics.data.socrata.com/resource/83s7-gkvh.json') {
    this.apiEndpoint = apiEndpoint;
  }

  /**
   * Build API URL with optional filters
   */
  public buildApiUrl(filters?: Record<string, string>): string {
    const url = new URL(this.apiEndpoint);

    // Set limit
    url.searchParams.set('$limit', '1000');

    // Add filters if provided
    if (filters && Object.keys(filters).length > 0) {
      const whereConditions = Object.entries(filters)
        .map(([key, value]) => `${key}='${value}'`)
        .join(' AND ');
      url.searchParams.set('$where', whereConditions);
    }

    // Order by modified date descending (using correct field name)
    url.searchParams.set('$order', 'modifiedon DESC');

    return url.toString();
  }

  /**
   * Parse a single row from Socrata API response
   */
  public parseSocrataCaseRow(row: SocrataApiRow): SocrataCase {
    const now = Date.now();

    // Parse dates with fallback
    const parseDate = (dateStr?: string): number => {
      if (!dateStr) return now;
      const timestamp = new Date(dateStr).getTime();
      return isNaN(timestamp) ? now : timestamp;
    };

    // Extract fields with actual API field names from the dataset
    const caseId = row.tyl_id || row.id || 'Unknown';
    const caseNumber = row.tyl_id || row.id || caseId;
    const title = row.title || row.tyl_name || 'Untitled';
    const status = row.statuscode || 'Unknown';
    const priority = row.prioritycode || null;
    const assignee = row.owneridname || null;
    const customer = row.customeridname || row.primary_contact_organization_name || null;
    const product = row.tyl_productmoduleproductidname || row.tyl_productsuiteproductidname || null;
    const createdDate = row.case_created_on || '';
    const modifiedDate = row.modifiedon || '';

    const createdTimestamp = parseDate(createdDate);
    const modifiedTimestamp = parseDate(modifiedDate);

    // Build URL to the case
    const url = `https://informatics.data.socrata.com/d/83s7-gkvh?case_id=${encodeURIComponent(caseId)}`;

    return {
      caseId,
      caseNumber,
      title,
      status,
      priority,
      assignee,
      customer,
      product,
      createdDate,
      createdTimestamp,
      modifiedDate,
      modifiedTimestamp,
      url,
      lastScraped: now,
    };
  }

  /**
   * Fetch all cases from Socrata API
   */
  public async fetchCases(): Promise<SocrataCase[]> {
    const url = this.buildApiUrl();

    const response = await fetch(url, {
      credentials: 'include', // Include cookies for authentication
      headers: {
        'Accept': 'application/json',
      },
    });

    if (!response.ok) {
      throw new Error(`API returned ${response.status}: ${response.statusText}`);
    }

    const data: SocrataApiRow[] = await response.json();

    return data.map(row => this.parseSocrataCaseRow(row));
  }

  /**
   * Fetch cases assigned to a specific user
   */
  public async fetchCasesForUser(username: string): Promise<SocrataCase[]> {
    const url = this.buildApiUrl({ assigned_to: username });

    const response = await fetch(url, {
      credentials: 'include',
      headers: {
        'Accept': 'application/json',
      },
    });

    if (!response.ok) {
      throw new Error(`API returned ${response.status}: ${response.statusText}`);
    }

    const data: SocrataApiRow[] = await response.json();

    return data.map(row => this.parseSocrataCaseRow(row));
  }
}
