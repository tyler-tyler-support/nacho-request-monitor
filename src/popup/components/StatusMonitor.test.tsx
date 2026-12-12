import { render, screen, waitFor } from '@testing-library/react';
import { StatusMonitor } from './StatusMonitor';

// Mock fetch for API calls
global.fetch = jest.fn();

describe('StatusMonitor Component', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should render loading state initially', () => {
    render(<StatusMonitor />);
    expect(screen.getByText(/loading system status/i)).toBeInTheDocument();
  });

  it('should show operational status when all systems operational', async () => {
    const mockHtml = '<html><body>All Systems Operational</body></html>';
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: true,
      text: async () => mockHtml,
    });

    render(<StatusMonitor />);

    await waitFor(() => {
      expect(screen.getByText(/all systems operational/i)).toBeInTheDocument();
    });
  });

  it('should show degraded status when performance degraded', async () => {
    const mockHtml = '<html><body>Degraded Performance</body></html>';
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: true,
      text: async () => mockHtml,
    });

    render(<StatusMonitor />);

    await waitFor(() => {
      expect(screen.getByText(/degraded performance/i)).toBeInTheDocument();
    });
  });

  it('should show partial outage status', async () => {
    const mockHtml = '<html><body>Partial System Outage</body></html>';
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: true,
      text: async () => mockHtml,
    });

    render(<StatusMonitor />);

    await waitFor(() => {
      expect(screen.getByText(/partial system outage/i)).toBeInTheDocument();
    });
  });

  it('should show major outage status', async () => {
    const mockHtml = '<html><body>Major System Outage</body></html>';
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: true,
      text: async () => mockHtml,
    });

    render(<StatusMonitor />);

    await waitFor(() => {
      expect(screen.getByText(/major system outage/i)).toBeInTheDocument();
    });
  });

  it('should show unknown status on fetch error', async () => {
    (global.fetch as jest.Mock).mockRejectedValueOnce(new Error('Network error'));

    render(<StatusMonitor />);

    await waitFor(() => {
      expect(screen.getByText(/unable to fetch system status/i)).toBeInTheDocument();
    });
  });

  it('should refresh status every 5 minutes', async () => {
    jest.useFakeTimers();

    const mockHtml = '<html><body>All Systems Operational</body></html>';
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      text: async () => mockHtml,
    });

    render(<StatusMonitor />);

    // Initial fetch
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledTimes(1);
    });

    // Fast-forward 5 minutes
    jest.advanceTimersByTime(5 * 60 * 1000);

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledTimes(2);
    });

    jest.useRealTimers();
  });

  it('should open status.socrata.com when clicked', async () => {
    const mockHtml = '<html><body>All Systems Operational</body></html>';
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: true,
      text: async () => mockHtml,
    });

    // Mock chrome.tabs.create
    const mockCreate = jest.fn();
    global.chrome = {
      tabs: {
        create: mockCreate,
      },
    } as any;

    render(<StatusMonitor />);

    await waitFor(() => {
      expect(screen.getByText(/all systems operational/i)).toBeInTheDocument();
    });

    // Click the status monitor
    const statusElement = screen.getByText(/all systems operational/i).closest('div');
    statusElement?.click();

    expect(mockCreate).toHaveBeenCalledWith({ url: 'https://status.socrata.com' });
  });

  it('should use correct CSS classes for each status', async () => {
    const statuses = [
      { html: 'All Systems Operational', expectedClass: 'operational' },
      { html: 'Degraded Performance', expectedClass: 'degraded' },
      { html: 'Major System Outage', expectedClass: 'outage' },
    ];

    for (const status of statuses) {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        text: async () => status.html,
      });

      const { container } = render(<StatusMonitor />);

      await waitFor(() => {
        const indicator = container.querySelector('.status-indicator');
        expect(indicator).toHaveClass(status.expectedClass);
      });
    }
  });
});
