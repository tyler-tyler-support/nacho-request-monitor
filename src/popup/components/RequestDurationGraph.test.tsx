import { render, screen, waitFor } from '@testing-library/react';
import { RequestDurationGraph } from './RequestDurationGraph';
import type { LogEntry } from '@shared/types';

const log = (domain: string, path: string, duration: number | null): LogEntry => ({
  url: `https://${domain}${path}`, method: 'GET', status: 200, ts: 1, requestId: `${domain}${path}${duration}`, domain, duration,
  sessionCookie: null, csrfToken: null, apiVersion: 'v2.0', resourceType: 'view', operation: 'read', format: 'json', errorCategory: null,
});

const storeWith = (byDomain: Record<string, LogEntry[]>) => {
  (global as any).chrome = {
    storage: { local: { get: jest.fn(async () => Object.fromEntries(Object.entries(byDomain).map(([d, l]) => [`logs:${d}`, l]))) } },
  };
};

describe('RequestDurationGraph', () => {
  it('shows the empty state, without reading storage, until there is a current domain', () => {
    storeWith({});
    render(<RequestDurationGraph currentDomain={null} logs={[]} />);
    expect(screen.getByText(/no duration data available for comparison/i)).toBeInTheDocument();
    expect(chrome.storage.local.get).not.toHaveBeenCalled();
  });

  it('explains when no endpoint exists on at least two hostnames', async () => {
    const mine = [log('a.example.gov', '/api/views/one', 100)];
    storeWith({ 'a.example.gov': mine });
    render(<RequestDurationGraph currentDomain="a.example.gov" logs={mine} />);
    expect(await screen.findByText(/no duration data available for comparison/i)).toBeInTheDocument();
  });

  it('ignores requests without a duration', async () => {
    const mine = [log('a.example.gov', '/api/views/one', null)];
    storeWith({ 'a.example.gov': mine, 'b.example.gov': [log('b.example.gov', '/api/views/one', 100)] });
    render(<RequestDurationGraph currentDomain="a.example.gov" logs={mine} />);
    expect(await screen.findByText(/no duration data available for comparison/i)).toBeInTheDocument();
  });

  it('flags an endpoint that is 20%+ slower than the all-domains average and shows the percentage', async () => {
    const mine = [log('a.example.gov', '/api/views/slow', 300)];
    storeWith({
      'a.example.gov': mine,
      'b.example.gov': [log('b.example.gov', '/api/views/slow', 100)],
    });
    render(<RequestDurationGraph currentDomain="a.example.gov" logs={mine} />);
    // average of domain averages = (300 + 100) / 2 = 200; 300 is 50% above it
    expect(await screen.findByText('+50%')).toBeInTheDocument();
    expect(screen.getByText('/api/views/slow')).toBeInTheDocument();
    expect(screen.getByText(/Average Request Duration by Endpoint/)).toBeInTheDocument();
  });

  it('does not flag endpoints that are only slightly slower, or faster', async () => {
    const mine = [log('a.example.gov', '/api/views/ok', 110), log('a.example.gov', '/api/views/fast', 50)];
    storeWith({
      'a.example.gov': mine,
      'b.example.gov': [log('b.example.gov', '/api/views/ok', 100), log('b.example.gov', '/api/views/fast', 150)],
    });
    render(<RequestDurationGraph currentDomain="a.example.gov" logs={mine} />);
    await waitFor(() => expect(screen.getByText('/api/views/ok')).toBeInTheDocument());
    expect(screen.getByText('/api/views/fast')).toBeInTheDocument();
    expect(screen.queryByText(/^\+\d+%$/)).not.toBeInTheDocument();
  });

  it('lists the flagged endpoints before the normal ones', async () => {
    const mine = [log('a.example.gov', '/api/views/normal', 100), log('a.example.gov', '/api/views/flagged', 500)];
    storeWith({
      'a.example.gov': mine,
      'b.example.gov': [log('b.example.gov', '/api/views/normal', 100), log('b.example.gov', '/api/views/flagged', 100)],
    });
    render(<RequestDurationGraph currentDomain="a.example.gov" logs={mine} />);
    await screen.findByText('+67%');
    const order = screen.getAllByText(/^\/api\/views\//).map((e) => e.textContent);
    expect(order).toEqual(['/api/views/flagged', '/api/views/normal']);
  });
});
