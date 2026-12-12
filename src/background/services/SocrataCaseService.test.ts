import { SocrataCaseService } from './SocrataCaseService';
import type { SocrataApiRow } from '@shared/types';

describe('SocrataCaseService', () => {
  let service: SocrataCaseService;

  beforeEach(() => {
    service = new SocrataCaseService();
    global.fetch = jest.fn();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('buildApiUrl', () => {
    it('should build basic URL without filters', () => {
      const url = service.buildApiUrl();
      expect(url).toContain('83s7-gkvh.json');
      expect(url).toContain('limit=1000');
      expect(url).toContain('order=modifiedon');
    });

    it('should build URL with filters', () => {
      const url = service.buildApiUrl({ assignee: 'John Doe' });
      expect(url).toContain('where=');
      expect(url).toContain('John');
      expect(url).toContain('Doe');
    });

    it('should build URL with custom endpoint', () => {
      const customService = new SocrataCaseService('https://custom.socrata.com/resource/test.json');
      const url = customService.buildApiUrl();
      expect(url).toContain('custom.socrata.com');
      expect(url).toContain('test.json');
      expect(url).toContain('limit=1000');
      expect(url).toContain('modifiedon'); // Updated field name
    });
  });

  describe('parseSocrataCaseRow', () => {
    it('should parse complete API row with actual field names', () => {
      const apiRow: SocrataApiRow = {
        tyl_id: '12345',
        title: 'Test Case',
        statuscode: 'Closed',
        prioritycode: 'Critical',
        owneridname: 'John Doe',
        customeridname: 'Acme Corp',
        tyl_productmoduleproductidname: 'Data Platform',
        case_created_on: '2024-01-15T10:30:00',
        modifiedon: '2024-01-16T14:20:00',
      };

      const parsed = service.parseSocrataCaseRow(apiRow);

      expect(parsed.caseId).toBe('12345');
      expect(parsed.caseNumber).toBe('12345');
      expect(parsed.title).toBe('Test Case');
      expect(parsed.status).toBe('Closed');
      expect(parsed.priority).toBe('Critical');
      expect(parsed.assignee).toBe('John Doe');
      expect(parsed.customer).toBe('Acme Corp');
      expect(parsed.product).toBe('Data Platform');
      expect(parsed.createdTimestamp).toBeGreaterThan(0);
      expect(parsed.modifiedTimestamp).toBeGreaterThan(0);
      expect(parsed.url).toContain('83s7-gkvh');
      expect(parsed.lastScraped).toBeGreaterThan(0);
    });

    it('should handle missing optional fields', () => {
      const apiRow: SocrataApiRow = {
        tyl_id: '99999',
        title: 'Minimal Case',
        statuscode: 'Open',
        case_created_on: '2024-01-15T10:30:00',
        modifiedon: '2024-01-16T14:20:00',
      };

      const parsed = service.parseSocrataCaseRow(apiRow);

      expect(parsed.caseId).toBe('99999');
      expect(parsed.priority).toBeNull();
      expect(parsed.assignee).toBeNull();
      expect(parsed.customer).toBeNull();
      expect(parsed.product).toBeNull();
    });

    it('should handle system ID fallback when tyl_id missing', () => {
      const apiRow: SocrataApiRow = {
        id: '00145d33-f351-f011-95f2-7c1e52cd57bf',
        title: 'Case with System ID Only',
        statuscode: 'Active',
        prioritycode: 'Medium',
        owneridname: 'Jane Smith',
        customeridname: 'Beta Inc',
        tyl_productsuiteproductidname: 'Support',
        case_created_on: '2024-01-15T10:30:00',
        modifiedon: '2024-01-16T14:20:00',
      };

      const parsed = service.parseSocrataCaseRow(apiRow);

      expect(parsed.caseId).toBe('00145d33-f351-f011-95f2-7c1e52cd57bf');
      expect(parsed.title).toBe('Case with System ID Only');
      expect(parsed.status).toBe('Active');
      expect(parsed.priority).toBe('Medium');
      expect(parsed.assignee).toBe('Jane Smith');
      expect(parsed.customer).toBe('Beta Inc');
      expect(parsed.product).toBe('Support');
    });

    it('should handle invalid dates gracefully', () => {
      const apiRow: SocrataApiRow = {
        tyl_id: '88888',
        title: 'Bad Date Case',
        statuscode: 'Open',
        case_created_on: 'invalid-date',
        modifiedon: 'also-invalid',
      };

      const parsed = service.parseSocrataCaseRow(apiRow);

      expect(parsed.createdTimestamp).toBeGreaterThan(0); // Should use current time as fallback
      expect(parsed.modifiedTimestamp).toBeGreaterThan(0);
    });
  });

  describe('fetchCases', () => {
    it('should fetch and parse cases successfully', async () => {
      const mockResponse: SocrataApiRow[] = [
        {
          tyl_id: '001',
          title: 'Case 1',
          statuscode: 'Open',
          prioritycode: 'High',
          owneridname: 'John Doe',
          customeridname: 'Customer A',
          case_created_on: '2024-01-15T10:30:00',
          modifiedon: '2024-01-16T14:20:00',
        },
        {
          tyl_id: '002',
          title: 'Case 2',
          statuscode: 'Pending',
          prioritycode: 'Low',
          owneridname: 'Jane Smith',
          customeridname: 'Customer B',
          case_created_on: '2024-01-17T10:30:00',
          modifiedon: '2024-01-18T14:20:00',
        },
      ];

      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: async () => mockResponse,
      });

      const cases = await service.fetchCases();

      expect(cases).toHaveLength(2);
      expect(cases[0].caseId).toBe('001');
      expect(cases[1].caseId).toBe('002');
    });

    it('should handle fetch errors', async () => {
      (global.fetch as jest.Mock).mockRejectedValueOnce(new Error('Network error'));

      await expect(service.fetchCases()).rejects.toThrow('Network error');
    });

    it('should handle non-OK response', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: false,
        status: 403,
        statusText: 'Forbidden',
      });

      await expect(service.fetchCases()).rejects.toThrow('API returned 403');
    });

    it('should handle empty response', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: async () => [],
      });

      const cases = await service.fetchCases();

      expect(cases).toHaveLength(0);
    });
  });

  describe('fetchCasesForUser', () => {
    it('should filter cases by assignee', async () => {
      const mockResponse: SocrataApiRow[] = [
        {
          tyl_id: '001',
          title: 'Case 1',
          statuscode: 'Open',
          owneridname: 'John Doe',
          case_created_on: '2024-01-15T10:30:00',
          modifiedon: '2024-01-16T14:20:00',
        },
      ];

      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: async () => mockResponse,
      });

      const cases = await service.fetchCasesForUser('John Doe');

      expect(cases).toHaveLength(1);
      expect(cases[0].assignee).toBe('John Doe');

      // Verify the URL was built with the filter
      const fetchCall = (global.fetch as jest.Mock).mock.calls[0][0];
      expect(fetchCall).toContain('where=');
      expect(fetchCall).toContain('John');
    });
  });
});
