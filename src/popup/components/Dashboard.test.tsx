import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { Dashboard } from './Dashboard';
import type { SocrataCase } from '@shared/types/socrata';

const mockGet = jest.fn();
const mockAddListener = jest.fn();
const mockRemoveListener = jest.fn();

global.chrome = {
  storage: {
    local: {
      get: mockGet,
    },
    onChanged: {
      addListener: mockAddListener,
      removeListener: mockRemoveListener,
    },
  },
} as any;

const DAY_MS = 24 * 60 * 60 * 1000;

function makeCase(overrides: Partial<SocrataCase>): SocrataCase {
  return {
    caseId: 'case-id',
    caseNumber: 'CASE-0000',
    title: 'Untitled case',
    status: 'Open',
    priority: null,
    assignee: null,
    customer: null,
    product: null,
    createdDate: new Date().toISOString(),
    createdTimestamp: Date.now(),
    modifiedDate: new Date().toISOString(),
    modifiedTimestamp: Date.now(),
    url: 'https://example.com',
    lastScraped: Date.now(),
    ...overrides,
  };
}

const recentOpenCase = makeCase({
  caseId: 'recent-open',
  status: 'New/Not Started',
  assignee: 'Alice',
  createdTimestamp: Date.now() - 1 * DAY_MS,
});

const oldOpenCase = makeCase({
  caseId: 'old-open',
  status: 'Open',
  assignee: 'Bob',
  createdTimestamp: Date.now() - 60 * DAY_MS,
});

const midRangeClosedCase = makeCase({
  caseId: 'mid-closed',
  status: 'Closed',
  assignee: 'Carol',
  createdTimestamp: Date.now() - 10 * DAY_MS,
});

describe('Dashboard date range filtering', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGet.mockResolvedValue({
      socrataCaseList: [recentOpenCase, oldOpenCase, midRangeClosedCase],
    });
  });

  it('renders the date range selector before the Case Management section', async () => {
    render(<Dashboard />);

    await waitFor(() => {
      expect(screen.getByText('Case Management')).toBeInTheDocument();
    });

    const rangeInput = screen.getByLabelText(/date range value/i);
    const caseManagementHeading = screen.getByText('Case Management');

    // eslint-disable-next-line no-bitwise
    const rangeComesFirst = Boolean(
      rangeInput.compareDocumentPosition(caseManagementHeading) & Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(rangeComesFirst).toBe(true);
  });

  it('includes cases within the default 3-month range in Open Cases and assignee breakdown', async () => {
    render(<Dashboard />);

    await waitFor(() => {
      const openCasesValue = screen.getByText('Open Cases', { selector: 'div' }).nextElementSibling;
      expect(openCasesValue).toHaveTextContent('2');
    });

    expect(screen.getByText('Alice')).toBeInTheDocument();
    expect(screen.getByText('Bob')).toBeInTheDocument();
  });

  it('narrowing the range from the top selector updates Open Cases and assignee cards together', async () => {
    render(<Dashboard />);

    await waitFor(() => {
      expect(screen.getByText('Alice')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/date range unit/i), { target: { value: 'day' } });

    await waitFor(() => {
      const openCasesValue = screen.getByText('Open Cases', { selector: 'div' }).nextElementSibling;
      expect(openCasesValue).toHaveTextContent('1');
    });

    expect(screen.getByText('Alice')).toBeInTheDocument();
    expect(screen.queryByText('Bob')).not.toBeInTheDocument();
  });
});

describe('Dashboard data source', () => {
  const openCases = () => Number(screen.getByText('Open Cases', { selector: 'div' }).nextElementSibling?.textContent);

  beforeEach(() => {
    jest.clearAllMocks();
    mockGet.mockResolvedValue({
      socrataCaseList: [recentOpenCase, midRangeClosedCase],
      // Archived scraper keys are ignored even if still present in storage
      dynamicsCaseList: [{ caseId: 'stale-scrape', status: 'Active', assignedTo: 'Dana', createdOnTimestamp: Date.now() }],
      zendeskTicketList: [{ ticketId: '900', status: 'open', assignee: 'Zed', requestedTimestamp: Date.now() }],
    });
  });

  it('counts open cases from the Socrata feed only', async () => {
    render(<Dashboard />);
    await waitFor(() => expect(openCases()).toBe(1));
    expect(screen.queryByText('Zed')).not.toBeInTheDocument();
    expect(screen.queryByText('Dana')).not.toBeInTheDocument();
  });

  it('reads only socrataCaseList from storage', async () => {
    render(<Dashboard />);
    await waitFor(() => expect(openCases()).toBe(1));
    const keys = mockGet.mock.calls.flatMap((c) => c[0]);
    expect(keys).toEqual(['socrataCaseList']);
  });

  it('has no source chips', async () => {
    render(<Dashboard />);
    await waitFor(() => expect(openCases()).toBe(1));
    expect(screen.queryByRole('button', { name: /^Zendesk/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^CRM/ })).not.toBeInTheDocument();
  });

  it('lists feed assignees in the Case Management tiles', async () => {
    render(<Dashboard />);
    await waitFor(() => expect(screen.getByText('Alice')).toBeInTheDocument());
  });
});
