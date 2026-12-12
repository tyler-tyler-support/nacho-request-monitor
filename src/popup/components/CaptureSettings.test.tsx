import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CaptureSettings } from './CaptureSettings';

let sync: Record<string, unknown>;
const set = jest.fn(async (items: Record<string, unknown>) => {
  Object.assign(sync, items);
});

const setup = async (initial: Record<string, unknown> = {}) => {
  sync = { ...initial };
  set.mockClear();
  (global as any).chrome = {
    ...(global as any).chrome,
    storage: {
      ...(global as any).chrome?.storage,
      sync: {
        get: jest.fn(async (keys: string[]) => Object.fromEntries(keys.filter((k) => k in sync).map((k) => [k, sync[k]]))),
        set,
      },
    },
  };
  const utils = render(<CaptureSettings />);
  await screen.findByLabelText('Log retention (days)');
  return utils;
};

describe('CaptureSettings (#11)', () => {
  it('shows the defaults: 7 days and an empty denylist', async () => {
    await setup();
    expect(screen.getByLabelText('Log retention (days)')).toHaveValue(7);
    expect(screen.getByText(/no hostnames are ignored/i)).toBeInTheDocument();
  });

  it('loads the saved retention and denylist', async () => {
    await setup({ retentionDays: 14, denylist: ['noisy.example.gov', 'staging.example.gov'] });
    await waitFor(() => expect(screen.getByLabelText('Log retention (days)')).toHaveValue(14));
    expect(screen.getByText('noisy.example.gov')).toBeInTheDocument();
    expect(screen.getByText('staging.example.gov')).toBeInTheDocument();
  });

  it('saves a valid retention value', async () => {
    await setup();
    const input = screen.getByLabelText('Log retention (days)');
    await userEvent.clear(input);
    await userEvent.type(input, '30');
    await userEvent.tab();
    await waitFor(() => expect(set).toHaveBeenCalledWith({ retentionDays: 30 }));
  });

  it.each(['0', '-3', '1.5', '366', ''])('rejects retention %j without saving', async (value) => {
    await setup();
    const input = screen.getByLabelText('Log retention (days)');
    await userEvent.clear(input);
    if (value) await userEvent.type(input, value);
    await userEvent.tab();
    expect(set).not.toHaveBeenCalledWith(expect.objectContaining({ retentionDays: expect.anything() }));
    expect(screen.getByRole('alert')).toHaveTextContent(/whole number of days between 1 and 365/i);
  });

  it('adds a hostname, normalizing a pasted URL, and saves the denylist', async () => {
    await setup({ denylist: ['existing.example.gov'] });
    await userEvent.type(screen.getByLabelText('Hostname to ignore'), 'https://Noisy.Example.GOV/api/x');
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() => expect(set).toHaveBeenCalledWith({ denylist: ['existing.example.gov', 'noisy.example.gov'] }));
    expect(screen.getByText('noisy.example.gov')).toBeInTheDocument();
    expect(screen.getByLabelText('Hostname to ignore')).toHaveValue('');
  });

  it('ignores duplicates and explains invalid hostnames', async () => {
    await setup({ denylist: ['dup.example.gov'] });
    const field = screen.getByLabelText('Hostname to ignore');
    await userEvent.type(field, 'DUP.example.gov');
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(set).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(/already ignored/i);

    await userEvent.clear(field);
    await userEvent.type(field, 'not a host');
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(set).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(/valid hostname/i);
  });

  it('removes a hostname and saves', async () => {
    await setup({ denylist: ['a.example.gov', 'b.example.gov'] });
    const row = screen.getByText('a.example.gov').closest('li') as HTMLElement;
    await userEvent.click(within(row).getByRole('button', { name: /remove a\.example\.gov/i }));
    await waitFor(() => expect(set).toHaveBeenCalledWith({ denylist: ['b.example.gov'] }));
    expect(screen.queryByText('a.example.gov')).not.toBeInTheDocument();
  });
});
