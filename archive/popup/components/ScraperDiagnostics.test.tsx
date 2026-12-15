import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ScraperDiagnostics } from './ScraperDiagnostics';
import { downloadText } from '../utils/download';

jest.mock('../utils/download', () => ({ downloadText: jest.fn() }));

const capture = {
  version: 1,
  generatedAt: '2026-01-02T03:04:05.000Z',
  scraper: 'zendesk',
  host: 'socrata.zendesk.com',
  selectors: [],
  skeletons: [],
  consoleErrors: [],
  requests: [],
  redaction: { textNodes: 2, textNodesKept: 0, emailsRemoved: 0, idsRemoved: 1, nodesTruncated: 0 },
};

const setup = async (opts: { health?: unknown; response?: unknown; tabs?: unknown[] } = {}) => {
  const sendMessage = jest.fn(async () => opts.response);
  (global as any).chrome = {
    ...(global as any).chrome,
    storage: {
      ...(global as any).chrome?.storage,
      local: {
        get: jest.fn(async () =>
          Object.fromEntries(
            Object.entries((opts.health ?? {}) as Record<string, unknown>).map(([k, v]) => [
              `scraperHealth:${k}`,
              v,
            ])
          )
        ),
      },
    },
    tabs: {
      query: jest.fn(async () => opts.tabs ?? [{ id: 7 }]),
      sendMessage,
    },
  };
  render(<ScraperDiagnostics />);
  await screen.findByText('Zendesk ticket scraper');
  return { sendMessage };
};

describe('ScraperDiagnostics (#84)', () => {
  beforeEach(() => (downloadText as jest.Mock).mockClear());

  it('shows each scraper as not seen yet when there is no health data', async () => {
    await setup();
    expect(screen.getAllByText(/not seen yet/i)).toHaveLength(3);
  });

  it('shows healthy and failing scrapers with their failing selectors', async () => {
    await setup({
      health: {
        zendesk: {
          lastChecked: '2026-01-02T00:00:00.000Z',
          lastSuccess: '2026-01-01T00:00:00.000Z',
          matched: [],
          failed: ['td.x'],
          failedSinceSuccess: ['td.x'],
        },
        kb: {
          lastChecked: '2026-01-02T00:00:00.000Z',
          lastSuccess: '2026-01-02T00:00:00.000Z',
          matched: ['a'],
          failed: [],
          failedSinceSuccess: [],
        },
      },
    });
    expect(screen.getByText(/1 selector not matching/i)).toBeInTheDocument();
    expect(screen.getByText('td.x')).toBeInTheDocument();
    expect(screen.getByText(/^healthy$/i)).toBeInTheDocument();
  });

  it('exports a capture from the active tab as a versioned JSON file', async () => {
    const { sendMessage } = await setup({ response: { capture } });
    await userEvent.click(screen.getByRole('button', { name: /export diagnostics/i }));
    await waitFor(() => expect(downloadText).toHaveBeenCalledTimes(1));
    expect(sendMessage).toHaveBeenCalledWith(7, { type: 'captureDiagnostics' });
    const [name, text, mime] = (downloadText as jest.Mock).mock.calls[0];
    expect(name).toBe('nacho-diagnostics-zendesk-20260102-030405.json');
    expect(mime).toBe('application/json');
    const file = JSON.parse(text);
    expect(file.formatVersion).toBe(1);
    expect(file.redactionReport.idsRemoved).toBe(1);
    expect(file.capture.redaction).toBeUndefined();
  });

  it('explains when no supported page answered', async () => {
    await setup({ response: undefined });
    await userEvent.click(screen.getByRole('button', { name: /export diagnostics/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/dynamics, zendesk or kb page/i);
    expect(downloadText).not.toHaveBeenCalled();
  });

  it('explains when the tab has no content script (sendMessage rejects)', async () => {
    const { sendMessage } = await setup();
    sendMessage.mockRejectedValueOnce(new Error('Could not establish connection'));
    await userEvent.click(screen.getByRole('button', { name: /export diagnostics/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/dynamics, zendesk or kb page/i);
  });
});
