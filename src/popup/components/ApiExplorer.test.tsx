import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiExplorer } from './ApiExplorer';

jest.mock('./ApiTroubleshooting', () => ({ ApiTroubleshooting: () => <div>troubleshooting</div> }));
jest.mock('./JsonViewer', () => ({ JsonViewer: ({ data }: { data: string }) => <pre data-testid="json">{data}</pre> }));

const fetchMock = jest.fn();
const response = (status: number, body: string, headers: Record<string, string> = {}, statusText = 'OK') => ({
  status,
  statusText,
  text: async () => body,
  headers: new Headers(headers),
});

const urlField = () => screen.getByLabelText('Request URL');
const send = () => userEvent.click(screen.getByRole('button', { name: 'Send' }));
const setValue = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });

beforeEach(() => {
  fetchMock.mockReset();
  (global as any).fetch = fetchMock;
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: jest.fn(async () => undefined) } });
});

describe('ApiExplorer', () => {
  it('cannot send without a URL', () => {
    render(<ApiExplorer />);
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends a GET with Accept: application/json and no body, then shows status, timing and body', async () => {
    fetchMock.mockResolvedValue(response(200, '{"ok":true}'));
    render(<ApiExplorer />);
    setValue(urlField(), 'https://demo.data.socrata.com/api/health');
    await send();

    await screen.findByText('200 OK');
    expect(fetchMock).toHaveBeenCalledWith('https://demo.data.socrata.com/api/health', { method: 'GET', headers: { Accept: 'application/json' } });
    expect(screen.getByTestId('json')).toHaveTextContent('{"ok":true}');
    expect(screen.getByText(/\d+ms/)).toBeInTheDocument();
  });

  it('hides the body editor for GET and DELETE and sends the typed body for POST', async () => {
    fetchMock.mockResolvedValue(response(201, '{}', {}, 'Created'));
    render(<ApiExplorer />);
    expect(screen.queryByLabelText('Request body')).not.toBeInTheDocument();

    await userEvent.selectOptions(screen.getByLabelText('HTTP method'), 'DELETE');
    expect(screen.queryByLabelText('Request body')).not.toBeInTheDocument();

    await userEvent.selectOptions(screen.getByLabelText('HTTP method'), 'POST');
    setValue(urlField(), 'https://demo.data.socrata.com/api/things');
    setValue(screen.getByLabelText('Request body'), 'hello');
    await send();

    await screen.findByText('201 Created');
    expect(fetchMock).toHaveBeenCalledWith('https://demo.data.socrata.com/api/things', { method: 'POST', headers: { Accept: 'application/json' }, body: 'hello' });
  });

  it('does not send a stale body when the method is switched back to GET', async () => {
    fetchMock.mockResolvedValue(response(200, '{}'));
    render(<ApiExplorer />);
    await userEvent.selectOptions(screen.getByLabelText('HTTP method'), 'PUT');
    setValue(screen.getByLabelText('Request body'), 'stale');
    await userEvent.selectOptions(screen.getByLabelText('HTTP method'), 'GET');
    setValue(urlField(), 'https://demo.data.socrata.com/x');
    await send();
    await screen.findByText('200 OK');
    expect(fetchMock.mock.calls[0][1]).not.toHaveProperty('body');
  });

  it('reports a network failure as status 0 with the error message', async () => {
    fetchMock.mockRejectedValue(new Error('Failed to fetch'));
    render(<ApiExplorer />);
    setValue(urlField(), 'https://nowhere.invalid/');
    await send();
    await screen.findByText('0 Network Error');
    expect(screen.getByTestId('json')).toHaveTextContent('Failed to fetch');
  });

  it('calls out the X-Socrata-RequestId header and copies it', async () => {
    fetchMock.mockResolvedValue(response(500, '{}', { 'X-Socrata-RequestId': 'req-abc-123' }, 'Server Error'));
    render(<ApiExplorer />);
    setValue(urlField(), 'https://demo.data.socrata.com/api/boom');
    await send();

    expect(await screen.findByText('req-abc-123')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Copy Request ID' }));
    await waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalledWith('req-abc-123'));
  });

  it('omits the request-id panel when the response has none', async () => {
    fetchMock.mockResolvedValue(response(200, '{}'));
    render(<ApiExplorer />);
    setValue(urlField(), 'https://demo.data.socrata.com/x');
    await send();
    await screen.findByText('200 OK');
    expect(screen.queryByText('X-Socrata-RequestId')).not.toBeInTheDocument();
  });
});
