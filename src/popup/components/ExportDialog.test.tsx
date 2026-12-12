import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ExportDialog } from './ExportDialog';
import type { LogEntry } from '@shared/types';

const log = (over: Partial<LogEntry> = {}): LogEntry => ({
  url: 'https://demo.data.socrata.com/api/views/abcd-1234/rows.json',
  method: 'GET',
  status: 500,
  ts: Date.UTC(2026, 11, 11, 20, 0, 0),
  requestId: 'req-1',
  domain: 'demo.data.socrata.com',
  duration: 240,
  sessionCookie: 'SESSION-SECRET',
  csrfToken: 'CSRF-SECRET',
  apiVersion: 'v2.0',
  resourceType: 'data',
  operation: 'read',
  format: 'json',
  errorCategory: 'server',
  ...over,
});

const readBlob = (blob: Blob) =>
  new Promise<string>((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.readAsText(blob);
  });

let downloads: { filename: string; blob: Blob }[];

beforeEach(() => {
  downloads = [];
  let lastBlob: Blob;
  (URL as any).createObjectURL = jest.fn((b: Blob) => {
    lastBlob = b;
    return 'blob:mock';
  });
  (URL as any).revokeObjectURL = jest.fn();
  jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    downloads.push({ filename: this.download, blob: lastBlob });
  });
  (global as any).chrome = {
    ...(global as any).chrome,
    storage: {
      ...(global as any).chrome?.storage,
      local: {
        get: jest.fn(async () => ({
          'logs:a.example.gov': [log({ domain: 'a.example.gov', requestId: 'a-1' })],
          'logs:b.example.gov': [log({ domain: 'b.example.gov', requestId: 'b-1' })],
          theme: 'dark',
        })),
      },
    },
  };
});
afterEach(() => jest.restoreAllMocks());

const setup = (props: Partial<React.ComponentProps<typeof ExportDialog>> = {}) => {
  const onClose = jest.fn();
  render(<ExportDialog open onClose={onClose} domain="demo.data.socrata.com" logs={[log(), log({ requestId: 'req-2' })]} {...props} />);
  return { onClose };
};
const exportNow = () => userEvent.click(screen.getByRole('button', { name: 'Export' }));

describe('ExportDialog (#12)', () => {
  it('exports this hostname as JSON by default, without cookie values', async () => {
    const { onClose } = setup();
    await exportNow();
    expect(downloads).toHaveLength(1);
    expect(downloads[0].filename).toMatch(/^nacho-logs-demo\.data\.socrata\.com-\d{8}-\d{6}\.json$/);
    const data = JSON.parse(await readBlob(downloads[0].blob));
    expect(Object.keys(data)).toEqual(['logs:demo.data.socrata.com']);
    expect(data['logs:demo.data.socrata.com']).toHaveLength(2);
    expect(JSON.stringify(data)).not.toContain('SECRET');
    expect(onClose).toHaveBeenCalled();
  });

  it('exports CSV when chosen', async () => {
    setup();
    await userEvent.selectOptions(screen.getByLabelText('Format'), 'csv');
    await exportNow();
    expect(downloads[0].filename).toMatch(/\.csv$/);
    const csv = await readBlob(downloads[0].blob);
    expect(csv.split('\r\n')[0]).toMatch(/^time,method,status,url,/);
    expect(csv).toContain('req-2');
    expect(csv).not.toContain('SECRET');
  });

  it('includes session and CSRF values only when the switch is turned on', async () => {
    const { container } = render(<ExportDialog open onClose={() => undefined} domain="h.example.gov" logs={[log()]} />);
    const sw = container.querySelector('forge-switch') as HTMLElement & { on?: boolean };
    sw.on = true;
    fireEvent(sw, new Event('change'));
    await exportNow();
    expect(await readBlob(downloads[0].blob)).toContain('SESSION-SECRET');
  });

  it('warns that cookie values are sensitive', () => {
    setup();
    expect(screen.getByText(/sensitive/i)).toBeInTheDocument();
  });

  it('exports every stored hostname when "All hostnames" is chosen', async () => {
    setup();
    await userEvent.selectOptions(screen.getByLabelText('Scope'), 'all');
    await exportNow();
    await waitFor(() => expect(downloads).toHaveLength(1));
    expect(downloads[0].filename).toMatch(/^nacho-logs-all-hosts-/);
    const data = JSON.parse(await readBlob(downloads[0].blob));
    expect(Object.keys(data).sort()).toEqual(['logs:a.example.gov', 'logs:b.example.gov']);
  });

  it('flattens all hostnames into one CSV with a domain column', async () => {
    setup();
    await userEvent.selectOptions(screen.getByLabelText('Scope'), 'all');
    await userEvent.selectOptions(screen.getByLabelText('Format'), 'csv');
    await exportNow();
    await waitFor(() => expect(downloads).toHaveLength(1));
    const csv = await readBlob(downloads[0].blob);
    expect(csv).toContain('a-1');
    expect(csv).toContain('b-1');
  });

  it('only offers all hostnames when no hostname is selected', () => {
    setup({ domain: null, logs: [] });
    expect(screen.getByLabelText('Scope')).toHaveValue('all');
    expect(screen.queryByRole('option', { name: /this hostname/i })).not.toBeInTheDocument();
  });

  it('closes without downloading on Cancel', async () => {
    const { onClose } = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(downloads).toHaveLength(0);
    expect(onClose).toHaveBeenCalled();
  });
});
