import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { Cases } from './Cases';
import type { SocrataCase } from '@shared/types/socrata';

const mockGet = jest.fn();
const mockSet = jest.fn();
const mockAddListener = jest.fn();
const mockRemoveListener = jest.fn();

global.chrome = {
  storage: {
    local: { get: mockGet, set: mockSet },
    onChanged: { addListener: mockAddListener, removeListener: mockRemoveListener },
  },
  tabs: { create: jest.fn() },
} as any;

const mk = (over: Partial<SocrataCase>): SocrataCase => ({
  caseId: 'CAS-001',
  caseNumber: 'CAS-001',
  title: 'Test Case 1',
  status: 'Active',
  priority: 'High',
  assignee: 'John Doe',
  customer: 'City of Example',
  product: 'Product A',
  createdDate: '2024-01-15',
  createdTimestamp: Date.now(),
  modifiedDate: '2024-01-15',
  modifiedTimestamp: Date.now(),
  url: 'https://example.crm.dynamics.com/case/001',
  lastScraped: Date.now(),
  ...over,
});

const mockCases: SocrataCase[] = [
  mk({}),
  mk({ caseId: 'CAS-002', title: 'Test Case 2', status: 'In Progress', priority: 'Normal', assignee: 'Jane Smith', url: 'https://example.crm.dynamics.com/case/002' }),
  mk({ caseId: 'CAS-003', title: 'Test Case 3', status: 'Closed', priority: 'Low', assignee: 'Bob Johnson' }),
];

const stored = (over: Record<string, unknown> = {}) =>
  mockGet.mockResolvedValue({ socrataCaseList: mockCases, casesSortBy: 'none', ...over });

describe('Cases Component', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGet.mockResolvedValue({ socrataCaseList: [], casesSortBy: 'none' });
  });

  it('should render empty state when no cases', async () => {
    render(<Cases />);
    await waitFor(() => expect(screen.getByText(/no cases tracked yet/i)).toBeInTheDocument());
  });

  it('reads only the Socrata feed from storage', async () => {
    stored();
    render(<Cases />);
    await waitFor(() => expect(screen.getByText('Test Case 1')).toBeInTheDocument());
    const keys = mockGet.mock.calls.flatMap((c) => c[0]);
    expect(keys).toContain('socrataCaseList');
    expect(keys).not.toContain('dynamicsCaseList');
    expect(keys).not.toContain('zendeskTicketList');
  });

  it('should display open cases and hide closed ones', async () => {
    stored();
    render(<Cases />);
    await waitFor(() => {
      expect(screen.getByText('Test Case 1')).toBeInTheDocument();
      expect(screen.getByText('Test Case 2')).toBeInTheDocument();
      expect(screen.queryByText('Test Case 3')).not.toBeInTheDocument();
    });
  });

  it('has no Zendesk filter, stale accordion or stale-hours control', async () => {
    stored();
    render(<Cases />);
    await waitFor(() => expect(screen.getByText('Test Case 1')).toBeInTheDocument());
    expect(screen.queryByText(/zendesk/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/stale/i)).not.toBeInTheDocument();
  });

  it('should group cases by status', async () => {
    stored({ casesSortBy: 'status' });
    const { container } = render(<Cases />);
    await waitFor(() => {
      const headerTexts = Array.from(container.querySelectorAll('h3.uppercase')).map((h) => h.textContent);
      expect(headerTexts.some((t) => t?.includes('Active'))).toBe(true);
      expect(headerTexts.some((t) => t?.includes('In Progress'))).toBe(true);
    });
  });

  it('should group cases by priority when selected', async () => {
    stored({ casesSortBy: 'priority' });
    const { container } = render(<Cases />);
    await waitFor(() => {
      const headerTexts = Array.from(container.querySelectorAll('h3.uppercase')).map((h) => h.textContent);
      expect(headerTexts.some((t) => t?.includes('High'))).toBe(true);
      expect(headerTexts.some((t) => t?.includes('Normal'))).toBe(true);
    });
  });

  it('should open case URL when clicked', async () => {
    stored();
    render(<Cases />);
    await waitFor(() => expect(screen.getByText('Test Case 1')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Test Case 1').closest('div')!);
    expect(chrome.tabs.create).toHaveBeenCalledWith({ url: 'https://example.crm.dynamics.com/case/001' });
  });

  it('should persist the group-by option', async () => {
    stored({ casesSortBy: 'status' });
    render(<Cases />);
    const sortSelect = await screen.findByDisplayValue('Status');
    fireEvent.change(sortSelect, { target: { value: 'priority' } });
    expect(mockSet).toHaveBeenCalledWith({ casesSortBy: 'priority' });
  });

  it('should refresh when socrataCaseList changes', async () => {
    stored({ socrataCaseList: mockCases.slice(0, 1) });
    render(<Cases />);
    await waitFor(() => expect(screen.getByText('Test Case 1')).toBeInTheDocument());
    const listener = mockAddListener.mock.calls[0][0];
    stored();
    listener({ socrataCaseList: { newValue: mockCases } });
    await waitFor(() => expect(screen.getByText('Test Case 2')).toBeInTheDocument());
  });
});
