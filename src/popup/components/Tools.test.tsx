import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { Tools } from './Tools';

// Mock fetch for API calls
global.fetch = jest.fn();

// Mock chrome.cookies
global.chrome = {
  cookies: {
    getAll: jest.fn().mockResolvedValue([]),
  },
} as any;

describe('Tools Component', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('DCAT Validator', () => {
    it('should render DCAT validator section', () => {
      render(<Tools />);
      expect(screen.getByText(/DCAT-US Schema v1.1 Validator/i)).toBeInTheDocument();
    });

    it('should validate valid DCAT data from URL', async () => {
      const validData = {
        conformsTo: 'https://project-open-data.cio.gov/v1.1/schema',
        dataset: [{
          title: 'Test Dataset',
          description: 'Test description',
          keyword: ['test'],
          modified: '2024-01-01',
          publisher: { name: 'Test Publisher' },
          contactPoint: { fn: 'John Doe', hasEmail: 'mailto:test@example.com' },
          identifier: 'test-123',
          accessLevel: 'public'
        }]
      };

      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: async () => validData,
      });

      render(<Tools />);

      // Expand DCAT section
      fireEvent.click(screen.getByText(/DCAT-US Schema v1.1 Validator/i));

      const input = screen.getByPlaceholderText(/https:\/\/example.gov\/data.json/i);
      const buttons = screen.getAllByRole('button');
      const button = buttons.find(b => b.textContent === 'Validate')!;

      fireEvent.change(input, { target: { value: 'https://example.gov/data.json' } });
      fireEvent.click(button);

      await waitFor(() => {
        expect(screen.getByText(/✓ Valid/i)).toBeInTheDocument();
        expect(screen.getByText(/1 dataset/i)).toBeInTheDocument();
      });
    });

    it('should show errors for invalid DCAT data', async () => {
      const invalidData = {
        // Missing conformsTo
        dataset: [{
          title: 'Test Dataset',
          // Missing required fields
        }]
      };

      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: async () => invalidData,
      });

      render(<Tools />);

      // Expand DCAT section
      fireEvent.click(screen.getByText(/DCAT-US Schema v1.1 Validator/i));

      const input = screen.getByPlaceholderText(/https:\/\/example.gov\/data.json/i);
      const buttons = screen.getAllByRole('button');
      const button = buttons.find(b => b.textContent === 'Validate')!;

      fireEvent.change(input, { target: { value: 'https://example.gov/data.json' } });
      fireEvent.click(button);

      await waitFor(() => {
        // Just check that errors are displayed
        expect(screen.getByText(/Errors \(/i)).toBeInTheDocument();
      });
    });

    it('should handle multiple URLs separated by commas', async () => {
      const validData = {
        conformsTo: 'https://project-open-data.cio.gov/v1.1/schema',
        dataset: []
      };

      (global.fetch as jest.Mock).mockResolvedValue({
        ok: true,
        json: async () => validData,
      });

      render(<Tools />);

      // Expand DCAT section
      fireEvent.click(screen.getByText(/DCAT-US Schema v1.1 Validator/i));

      const input = screen.getByPlaceholderText(/https:\/\/example.gov\/data.json/i);
      fireEvent.change(input, { target: { value: 'https://a.gov/data.json, https://b.gov/data.json' } });

      const buttons = screen.getAllByRole('button');
      const button = buttons.find(b => b.textContent === 'Validate')!;
      fireEvent.click(button);

      await waitFor(() => {
        expect(global.fetch).toHaveBeenCalledTimes(2);
      });
    });
  });

  describe('Dataset Lister', () => {
    it('should render dataset lister section', () => {
      render(<Tools />);
      expect(screen.getByText(/Dataset Lister/i)).toBeInTheDocument();
    });

    it('should fetch and display datasets from domain', async () => {
      const mockResponse = {
        results: [
          {
            resource: {
              id: 'abc-123',
              name: 'Crime Data',
              description: 'Crime statistics',
              type: 'dataset'
            },
            link: 'https://data.example.com/d/abc-123'
          },
          {
            resource: {
              id: 'def-456',
              name: 'Budget Data',
              description: 'City budget',
              type: 'dataset'
            },
            link: 'https://data.example.com/d/def-456'
          }
        ]
      };

      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: async () => mockResponse,
      });

      render(<Tools />);

      // Expand Dataset Lister section
      fireEvent.click(screen.getByText(/Dataset Lister/i));

      const input = screen.getByPlaceholderText(/data.seattle.gov/i);
      const buttons = screen.getAllByRole('button');
      const button = buttons.find(b => b.textContent === 'List Datasets')!;

      fireEvent.change(input, { target: { value: 'data.example.com' } });
      fireEvent.click(button);

      await waitFor(() => {
        expect(screen.getByText(/Crime Data/i)).toBeInTheDocument();
        expect(screen.getByText(/Budget Data/i)).toBeInTheDocument();
        expect(screen.getByText(/2 datasets/i)).toBeInTheDocument();
      });
    });

    it('should strip protocol from domain input', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: async () => ({ results: [] }),
      });

      render(<Tools />);

      // Expand Dataset Lister section
      fireEvent.click(screen.getByText(/Dataset Lister/i));

      const input = screen.getByPlaceholderText(/data.seattle.gov/i);
      fireEvent.change(input, { target: { value: 'https://data.example.com/' } });

      const buttons = screen.getAllByRole('button');
      const button = buttons.find(b => b.textContent === 'List Datasets')!;
      fireEvent.click(button);

      await waitFor(() => {
        const call = (global.fetch as jest.Mock).mock.calls[0];
        // Should build API URL with cleaned domain
        expect(call[0]).toBe('https://data.example.com/api/catalog/v1?domains=data.example.com&limit=10000&only=datasets');
      });
    });

    it('should show error when no datasets found', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: async () => ({ results: [] }),
      });

      render(<Tools />);

      // Expand Dataset Lister section
      fireEvent.click(screen.getByText(/Dataset Lister/i));

      const input = screen.getByPlaceholderText(/data.seattle.gov/i);
      const buttons = screen.getAllByRole('button');
      const button = buttons.find(b => b.textContent === 'List Datasets')!;

      fireEvent.change(input, { target: { value: 'empty.example.com' } });
      fireEvent.click(button);

      await waitFor(() => {
        expect(screen.getByText(/no datasets found/i)).toBeInTheDocument();
      });
    });
  });

  describe('Accordion behavior', () => {
    it('should toggle tool sections on click', () => {
      render(<Tools />);

      // Tools should be collapsed by default - content not in DOM
      expect(screen.queryByText(/Learn more at/i)).not.toBeInTheDocument();

      // Click to expand
      const dcatHeader = screen.getByText(/DCAT-US Schema v1.1 Validator/i);
      fireEvent.click(dcatHeader);

      expect(screen.getByText(/Learn more at/i)).toBeInTheDocument();
    });
  });
});
