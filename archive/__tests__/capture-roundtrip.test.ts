/** @jest-environment jsdom */
// The sanitizer and the scrub check must agree: anything the app exports must pass the check.
import { buildCapture, buildDiagnosticsExport } from '../shared/utils/captureFormat';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { checkText } = jest.requireActual('../../scripts/capture-check.js') as {
  checkText: (t: string, n?: string) => { ok: boolean; findings: { rule: string; path: string }[] };
};

it('an exported capture of a page full of customer data passes capture:check', () => {
  const doc = document.implementation.createHTMLDocument('t');
  doc.body.innerHTML = `
    <table><tbody data-test-id="generic-table-body">
      <tr data-test-id="generic-table-row" id="row-3f2504e0-4f89-41d3-9a0c-0305e82c3301">
        <td data-test-id="generic-table-cells-id">#1234567</td>
        <td data-test-id="ticket-table-cells-subject"><a href="https://x.test/?t=secret">Jane Doe jane@acme.com</a></td>
        <td aria-label="Acme Corp" data-customer="Jane Doe"><button>Save</button></td>
      </tr>
    </tbody></table>`;
  const capture = buildCapture({
    scraper: 'zendesk',
    doc,
    url: 'https://socrata.zendesk.com/agent/filters/9?secret=1',
    errors: ['[Zendesk Scraper] Error parsing row 3 for Jane Doe jane@acme.com 123456789'],
    requests: [
      {
        url: 'https://socrata.zendesk.com/api/v2/users/jane.doe%40acme.com/tickets?q=x',
        status: 200,
      },
    ],
  });
  const text = JSON.stringify(buildDiagnosticsExport(capture));
  const res = checkText(text);
  expect(res.findings.filter((f) => f.rule !== 'name-like-token')).toEqual([]);
  expect(res.ok).toBe(true);
});
