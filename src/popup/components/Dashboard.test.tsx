import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { Dashboard } from './Dashboard';
import type { SocrataCase } from '@shared/types/socrata';
import type { CaseData } from '@shared/types/cases';
import type { ZendeskTicket } from '@shared/types/zendesk';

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

describe('Dashboard sources (#15)', () => {
  const dynamicsCase = (over: Partial<CaseData> = {}): CaseData => ({
    caseId: 'crm-only', title: 'Scraped', status: 'Active', priority: null, modifiedBy: null, product: null, createdOn: null,
    createdOnTimestamp: Date.now() - 2 * DAY_MS, url: '#', lastScraped: Date.now(), assignedTo: 'Dana', ...over,
  });
  const ticket = (over: Partial<ZendeskTicket> = {}): ZendeskTicket => ({
    ticketId: '900', subject: 'Z', status: 'open', requester: 'Pat', organization: null, assignee: 'Zed', requested: '',
    requestedTimestamp: Date.now() - 3 * DAY_MS, url: '#', lastScraped: Date.now(), ...over,
  });
  const openCases = () => Number(screen.getByText('Open Cases', { selector: 'div' }).nextElementSibling?.textContent);

  beforeEach(() => {
    jest.clearAllMocks();
    mockGet.mockResolvedValue({
      socrataCaseList: [recentOpenCase],
      dynamicsCaseList: [dynamicsCase()],
      zendeskTicketList: [ticket(), ticket({ ticketId: '901', status: 'solved' })],
    });
  });

  it('counts open cases from the feed, scraped CRM cases and open Zendesk tickets (solved tickets are closed)', async () => {
    render(<Dashboard />);
    // 1 feed case + 1 scraped-only CRM case + 1 open ticket (the solved one is closed)
    await waitFor(() => expect(openCases()).toBe(3));
  });

  it('counts a case that is in both the feed and the CRM scrape once', async () => {
    mockGet.mockResolvedValue({
      socrataCaseList: [recentOpenCase],
      dynamicsCaseList: [dynamicsCase({ caseId: 'recent-open' })],
      zendeskTicketList: [],
    });
    render(<Dashboard />);
    await waitFor(() => expect(openCases()).toBe(1));
  });

  it('shows data even when the Socrata feed is off (no socrataCaseList)', async () => {
    mockGet.mockResolvedValue({ dynamicsCaseList: [dynamicsCase()], zendeskTicketList: [ticket()] });
    render(<Dashboard />);
    await waitFor(() => expect(openCases()).toBe(2));
  });

  it('lets each source be switched off with the source chips', async () => {
    render(<Dashboard />);
    await waitFor(() => expect(openCases()).toBe(3));

    fireEvent.click(screen.getByRole('button', { name: /^Zendesk/ }));
    await waitFor(() => expect(openCases()).toBe(2));

    fireEvent.click(screen.getByRole('button', { name: /^Zendesk/ }));
    fireEvent.click(screen.getByRole('button', { name: /^CRM/ }));
    await waitFor(() => expect(openCases()).toBe(1));
  });

  it('lists assignees from every source in the Case Management tiles', async () => {
    render(<Dashboard />);
    await waitFor(() => expect(screen.getByText('Zed')).toBeInTheDocument());
    expect(screen.getByText('Dana')).toBeInTheDocument();
    expect(screen.getByText('Alice')).toBeInTheDocument();
  });
});
