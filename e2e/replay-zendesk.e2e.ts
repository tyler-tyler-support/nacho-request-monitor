// Fixture replay (#86): a sanitized capture of a Zendesk filter view is served at the real URL and the
// real zendesk-scraper.js content script runs against it. Static fixtures do NOT cover lazy rendering,
// virtual scrolling or live data; those still need a live pass (#27).
import { expect, test } from './fixtures';
import { findAll, loadSkeleton, renderSkeleton, testId, type SkelNode } from './replay/skeleton';

const URL = 'https://socrata.zendesk.com/agent/filters/1001';
const T0 = Date.UTC(2026, 11, 1, 12, 0, 0);

/** Captured text is masked ("xxxx"), so give the cells the scraper reads synthetic values. */
function fill(body: SkelNode, { idColumn }: { idColumn: boolean }): SkelNode {
  const rows = findAll(body, (n) => testId(n) === 'generic-table-row');
  rows.forEach((row, i) => {
    const n = 1001 + i;
    const set = (pred: (x: SkelNode) => boolean, f: (x: SkelNode) => void) => findAll(row, pred).forEach(f);
    set((x) => testId(x) === 'ticket-table-cells-subject', (td) => {
      const a = findAll(td, (x) => x.tag === 'a')[0];
      a.text = `Subject ${n}`;
      a.attrs = { ...a.attrs, href: `tickets/${n}` };
    });
    set((x) => x.tag === 'span' && x.attrs?.['aria-label'] !== undefined, (s) => (s.attrs!['aria-label'] = 'open'));
    const labelled = findAll(row, (x) => x.tag === 'td' && x.attrs?.['aria-label'] !== undefined);
    if (labelled[0]) labelled[0].attrs!['aria-label'] = `Requester ${n}`;
    if (labelled[1]) labelled[1].attrs!['aria-label'] = `Org ${n}`;
    set((x) => x.tag === 'time', (t) => {
      t.text = 'Dec 1';
      t.attrs = { datetime: new Date(T0).toISOString() };
    });
    set((x) => testId(x) === 'ticket-table-cells-assignee', (td) => (td.text = 'Alex Agent'));
    if (idColumn) row.children!.unshift({ tag: 'td', attrs: { 'data-test-id': 'generic-table-cells-id' }, text: `#${n}` });
  });
  return body;
}

const page = (body: SkelNode) =>
  `<!doctype html><html><body><table>${renderSkeleton(body)}</table></body></html>`;

async function replay(extContext: import('@playwright/test').BrowserContext, html: string) {
  const p = await extContext.newPage();
  await p.route('https://socrata.zendesk.com/**', (r) =>
    r.request().url() === URL ? r.fulfill({ contentType: 'text/html', body: html }) : r.fulfill({ status: 204, body: '' })
  );
  await p.goto(URL);
  return p;
}

test.describe('Zendesk scraper against a captured filter view', () => {
  test.beforeEach(async ({ worker }) => {
    await worker.evaluate(() => chrome.storage.local.remove('zendeskTicketList'));
  });

  test('writes zendeskTicketList when the view has an ID column', async ({ extContext, worker }) => {
    const p = await replay(extContext, page(fill(loadSkeleton('zendesk-filter.skeleton.json'), { idColumn: true })));
    await expect.poll(() => worker.evaluate(async () => (await chrome.storage.local.get('zendeskTicketList')).zendeskTicketList)).toHaveLength(3);
    const list = await worker.evaluate(async () => (await chrome.storage.local.get('zendeskTicketList')).zendeskTicketList);
    expect(list[0]).toMatchObject({
      ticketId: '1001',
      subject: 'Subject 1001',
      status: 'open',
      requester: 'Requester 1001',
      organization: 'Org 1001',
      assignee: 'Alex Agent',
      requestedTimestamp: T0,
      url: 'https://socrata.zendesk.com/agent/tickets/1001',
    });
    await p.close();
  });

  // The captured view has no `generic-table-cells-id` cell, so the scraper skips every row and writes nothing.
  // This is a real finding for #27: remove `test.fail` when the scraper stops depending on that column.
  test.fail('writes zendeskTicketList for the view exactly as captured (no ID column)', async ({ extContext, worker }) => {
    const p = await replay(extContext, page(fill(loadSkeleton('zendesk-filter.skeleton.json'), { idColumn: false })));
    await p.waitForTimeout(2500);
    const list = await worker.evaluate(async () => (await chrome.storage.local.get('zendeskTicketList')).zendeskTicketList);
    expect(list ?? []).toHaveLength(3);
    await p.close();
  });

  test('drift: every selector the scraper uses matches the captured structure', async () => {
    const present = new Set(findAll(loadSkeleton('zendesk-filter.skeleton.json'), (n) => !!testId(n)).map(testId));
    const needed = [
      'generic-table-row',
      'generic-table-cells-id',
      'ticket-table-cells-subject',
      'ticket-table-cells-status',
      'generic-table-cells-date',
      'ticket-table-cells-assignee',
    ];
    // Known gaps, each tied to an issue. A gap that closes must be removed from here (the second assertion).
    const KNOWN_MISSING: Record<string, string> = { 'generic-table-cells-id': '#27' };
    const missing = needed.filter((id) => !present.has(id));
    expect(
      missing.filter((id) => !(id in KNOWN_MISSING)),
      'NEW drift: data-test-id values the scraper reads that the captured view lacks'
    ).toEqual([]);
    expect(
      Object.keys(KNOWN_MISSING).filter((id) => !missing.includes(id)),
      'stale KNOWN_MISSING entries (the capture now has them): remove'
    ).toEqual([]);
  });
});
