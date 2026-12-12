import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { Cases } from './Cases';
import type { CaseData } from '@shared/types/cases';

// Mock chrome.storage
const mockGet = jest.fn();
const mockSet = jest.fn();
const mockAddListener = jest.fn();
const mockRemoveListener = jest.fn();

global.chrome = {
  storage: {
    local: {
      get: mockGet,
      set: mockSet,
    },
    sync: {
      get: mockGet,
    },
    onChanged: {
      addListener: mockAddListener,
      removeListener: mockRemoveListener,
    },
  },
  tabs: {
    create: jest.fn(),
  },
} as any;

const mockCases: CaseData[] = [
  {
    caseId: 'CAS-001',
    title: 'Test Case 1',
    status: 'Active',
    priority: 'High',
    modifiedBy: 'John Doe',
    assignedTo: 'John Doe',
    product: 'Product A',
    createdOn: '2024-01-15',
    url: 'https://example.crm.dynamics.com/case/001',
    lastScraped: Date.now(),
    lastVisited: Date.now() - 24 * 60 * 60 * 1000, // 1 day ago
  },
  {
    caseId: 'CAS-002',
    title: 'Test Case 2',
    status: 'In Progress',
    priority: 'Normal',
    modifiedBy: 'Jane Smith',
    assignedTo: 'Jane Smith',
    product: 'Product B',
    createdOn: '2024-01-16',
    url: 'https://example.crm.dynamics.com/case/002',
    lastScraped: Date.now(),
    lastVisited: null, // Never visited
  },
  {
    caseId: 'CAS-003',
    title: 'Test Case 3',
    status: 'Closed',
    priority: 'Low',
    modifiedBy: 'Bob Johnson',
    assignedTo: 'Bob Johnson',
    product: 'Product C',
    createdOn: '2024-01-10',
    url: 'https://example.crm.dynamics.com/case/003',
    lastScraped: Date.now(),
    lastVisited: Date.now() - 72 * 60 * 60 * 1000, // 3 days ago (stale)
  },
];

describe('Cases Component', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGet.mockResolvedValue({
      dynamicsCaseList: [],
      casesSortBy: 'none',
      staleCasesHours: 48,
    });
  });

  it('should render empty state when no cases', async () => {
    render(<Cases />);

    await waitFor(() => {
      expect(screen.getByText(/no cases or tickets/i)).toBeInTheDocument();
    });
  });

  it('should display cases from storage', async () => {
    mockGet.mockResolvedValue({
      dynamicsCaseList: mockCases,
      casesSortBy: 'none',
      staleCasesHours: 48,
    });

    render(<Cases />);

    await waitFor(() => {
      expect(screen.getByText('Test Case 1')).toBeInTheDocument();
      expect(screen.getByText('Test Case 2')).toBeInTheDocument();
      // Test Case 3 is closed, so it won't be displayed
    });
  });

  it('should not display closed cases by default', async () => {
    mockGet.mockResolvedValue({
      dynamicsCaseList: mockCases,
      casesSortBy: 'none',
      staleCasesHours: 48,
    });

    render(<Cases />);

    await waitFor(() => {
      expect(screen.getByText('Test Case 1')).toBeInTheDocument();
      expect(screen.getByText('Test Case 2')).toBeInTheDocument();
      expect(screen.queryByText('Test Case 3')).not.toBeInTheDocument(); // Closed
    });
  });

  it('should identify stale cases correctly', async () => {
    const now = Date.now();
    const staleCases: CaseData[] = [
      {
        caseId: 'CAS-STALE',
        title: 'Stale Case',
        status: 'Active',
        priority: 'High',
        modifiedBy: 'John Doe',
        product: 'Product A',
        createdOn: '2024-01-01',
        url: 'https://example.crm.dynamics.com/case/stale',
        lastScraped: now,
        lastVisited: now - 72 * 60 * 60 * 1000, // 72 hours ago (stale)
      },
    ];

    mockGet.mockResolvedValue({
      dynamicsCaseList: staleCases,
      casesSortBy: 'none',
      staleCasesHours: 48,
    });

    render(<Cases />);

    await waitFor(() => {
      expect(screen.getByText(/1 stale/i)).toBeInTheDocument();
    });
  });

  it('should group cases by status by default', async () => {
    mockGet.mockResolvedValue({
      dynamicsCaseList: mockCases.filter(c => c.status !== 'Closed'), // Remove closed
      casesSortBy: 'status',
      staleCasesHours: 48,
    });

    const { container } = render(<Cases />);

    await waitFor(() => {
      // Check for group headers with count
      const headers = container.querySelectorAll('h3.uppercase');
      expect(headers.length).toBeGreaterThan(0);
      const headerTexts = Array.from(headers).map(h => h.textContent);
      expect(headerTexts.some(t => t?.includes('Active'))).toBe(true);
      expect(headerTexts.some(t => t?.includes('In Progress'))).toBe(true);
    });
  });

  it('should group cases by priority when selected', async () => {
    mockGet.mockResolvedValue({
      dynamicsCaseList: mockCases.filter(c => c.status !== 'Closed'), // Remove closed
      casesSortBy: 'priority',
      staleCasesHours: 48,
    });

    const { container } = render(<Cases />);

    await waitFor(() => {
      // Check for group headers with count
      const headers = container.querySelectorAll('h3.uppercase');
      expect(headers.length).toBeGreaterThan(0);
      const headerTexts = Array.from(headers).map(h => h.textContent);
      expect(headerTexts.some(t => t?.includes('High'))).toBe(true);
      expect(headerTexts.some(t => t?.includes('Normal'))).toBe(true);
    });
  });

  it('should open case URL when clicked', async () => {
    mockGet.mockResolvedValue({
      dynamicsCaseList: mockCases,
      casesSortBy: 'none',
      staleCasesHours: 48,
    });

    const mockTabsCreate = jest.fn();
    (global.chrome.tabs.create as jest.Mock) = mockTabsCreate;

    render(<Cases />);

    await waitFor(() => {
      expect(screen.getByText('Test Case 1')).toBeInTheDocument();
    });

    const caseLink = screen.getByText('Test Case 1').closest('a') || screen.getByText('Test Case 1').closest('div');
    fireEvent.click(caseLink!);

    expect(mockTabsCreate).toHaveBeenCalledWith({
      url: 'https://example.crm.dynamics.com/case/001',
    });
  });

  it('should change sort/group option', async () => {
    mockGet.mockResolvedValue({
      dynamicsCaseList: mockCases,
      casesSortBy: 'status',
      staleCasesHours: 48,
    });

    const { container } = render(<Cases />);

    await waitFor(() => {
      // Check that section headers exist
      expect(screen.getByText(/active/i)).toBeInTheDocument();
    });

    // Expand the Active section by clicking the button
    const activeButton = container.querySelector('button:has(h3)');
    if (activeButton) {
      fireEvent.click(activeButton);
    }

    // With "All Assignees" + status grouping, Active further breaks down by assignee -
    // expand that subgroup (John Doe, from CAS-001's assignedTo) to reveal the case.
    // (Use getByRole here, not getByText - "John Doe" also appears as an <option> in the
    // assignee filter select.)
    const johnDoeSubGroupButton = await screen.findByRole('button', { name: /John Doe/ });
    fireEvent.click(johnDoeSubGroupButton);

    await waitFor(() => {
      expect(screen.getByText('Test Case 1')).toBeInTheDocument();
    });

    // Find the select dropdown
    // The page has several selects (assignee, date range, group by); target Group by via its value
    const sortSelect = screen.getByDisplayValue('Status');
    expect(sortSelect).toHaveValue('status');

    // Change to priority
    fireEvent.change(sortSelect, { target: { value: 'priority' } });

    expect(mockSet).toHaveBeenCalledWith({ casesSortBy: 'priority' });
  });

  it('should handle storage changes and refresh', async () => {
    mockGet.mockResolvedValue({
      dynamicsCaseList: mockCases.slice(0, 1),
      casesSortBy: 'none',
      staleCasesHours: 48,
    });

    render(<Cases />);

    await waitFor(() => {
      expect(screen.getByText('Test Case 1')).toBeInTheDocument();
    });

    // Simulate storage change
    const storageListener = mockAddListener.mock.calls[0][0];

    mockGet.mockResolvedValue({
      dynamicsCaseList: mockCases,
      casesSortBy: 'none',
      staleCasesHours: 48,
    });

    storageListener({ dynamicsCaseList: { newValue: mockCases } });

    await waitFor(() => {
      expect(screen.getByText('Test Case 2')).toBeInTheDocument();
    });
  });
});
