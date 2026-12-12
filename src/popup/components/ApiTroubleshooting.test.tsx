import { render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import logsReducer from '../store/slices/logsSlice';
import { ApiTroubleshooting } from './ApiTroubleshooting';

const renderIt = () => {
  const store = configureStore({ reducer: { logs: logsReducer } });
  store.dispatch({ type: 'logs/setCurrentDomain', payload: 'demo.data.socrata.com' });
  return render(
    <Provider store={store}>
      <ApiTroubleshooting />
    </Provider>
  );
};

const cardFor = (name: string) => screen.getByText(name).closest('forge-card') as HTMLElement;
const sendIn = (name: string) => within(cardFor(name)).getByRole('button', { name: 'Send' });
const goToTab = (name: string) => userEvent.click(screen.getByRole('tab', { name: new RegExp(`^${name}`) }));

describe('ApiTroubleshooting confirmation for state-changing calls (#18)', () => {
  const fetchMock = jest.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockResolvedValue({ status: 200, text: async () => '{}', headers: new Headers() });
    (global as any).fetch = fetchMock;
    (global as any).chrome = {
      ...(global as any).chrome,
      cookies: { getAll: jest.fn(async () => [{ name: '_frontend_session', value: 'abc' }]) },
    };
  });

  it('sends a GET immediately, with no confirmation', async () => {
    renderIt();
    await userEvent.click(sendIn('Catalog API'));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: 'GET' });
    expect(screen.queryByText(/confirm/i)).not.toBeInTheDocument();
  });

  it('asks before sending a DELETE and shows the method, domain and full URL', async () => {
    renderIt();
    await goToTab('Admin');
    await userEvent.click(sendIn('Delete Asset'));

    expect(fetchMock).not.toHaveBeenCalled();
    const dialog = screen.getByRole('heading', { name: /confirm delete request/i }).parentElement as HTMLElement;
    expect(within(dialog).getByText('DELETE')).toBeInTheDocument();
    expect(within(dialog).getByText('demo.data.socrata.com')).toBeInTheDocument();
    expect(within(dialog).getByText(/https:\/\/demo\.data\.socrata\.com\//)).toBeInTheDocument();
  });

  it('does nothing when the confirmation is cancelled', async () => {
    renderIt();
    await goToTab('Admin');
    await userEvent.click(sendIn('Delete Asset'));
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.queryByRole('heading', { name: /confirm delete request/i })).not.toBeInTheDocument();
  });

  it('sends the request only after it is confirmed', async () => {
    renderIt();
    await goToTab('Admin');
    await userEvent.click(sendIn('Delete Asset'));
    await userEvent.click(screen.getByRole('button', { name: /send delete/i }));

    await waitFor(() => expect(fetchMock.mock.calls.some((c) => c[1]?.method === 'DELETE')).toBe(true));
    expect(screen.queryByRole('heading', { name: /confirm delete request/i })).not.toBeInTheDocument();
  });

  it.each([
    ['Publishing', 'Publish Working Copy', 'POST'],
    ['Users & Roles', 'Transfer Ownership', 'PUT'],
  ])('also confirms %s -> %s (%s)', async (tab, call, method) => {
    renderIt();
    await goToTab(tab);
    await userEvent.click(sendIn(call));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: new RegExp(`confirm ${method} request`, 'i') })).toBeInTheDocument();
  });

  it('confirms against the edited URL, not the template', async () => {
    renderIt();
    await goToTab('Admin');
    const input = within(cardFor('Delete Asset')).getByLabelText('Delete Asset URL');
    await userEvent.clear(input);
    await userEvent.type(input, 'https://demo.data.socrata.com/api/views/abcd-1234');
    await userEvent.click(sendIn('Delete Asset'));
    const dialog = screen.getByRole('heading', { name: /confirm delete request/i }).parentElement as HTMLElement;
    expect(within(dialog).getByText('https://demo.data.socrata.com/api/views/abcd-1234')).toBeInTheDocument();
  });
});
