import { createToolboxBridge, TOOLBOX_SESSION_URL, MAX_COOKIE_LENGTH } from './ToolboxBridge';

const HOST = 'data.example.gov';
const COOKIE = 'a=1; _frontend_session=FAKE_SESSION; socrata-csrf-token=FAKE_CSRF';

const setup = (enabled = true) => {
  const fetchFn = jest.fn().mockResolvedValue({ ok: true });
  const bridge = createToolboxBridge({ fetchFn, isEnabled: () => enabled });
  return { fetchFn, bridge };
};

describe('ToolboxBridge', () => {
  it('POSTs full hostname and full cookie header to the portal', async () => {
    const { fetchFn, bridge } = setup();
    await bridge.push(HOST, COOKIE);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe(TOOLBOX_SESSION_URL);
    expect(url).toBe('http://127.0.0.1:5173/api/session/extension');
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({ 'Content-Type': 'application/json', 'X-Toolbox-Extension': '1' });
    expect(JSON.parse(init.body)).toEqual({ domain: HOST, cookie: COOKIE });
  });

  it('skips unchanged cookie for the same domain, pushes when it changes', async () => {
    const { fetchFn, bridge } = setup();
    await bridge.push(HOST, COOKIE);
    await bridge.push(HOST, COOKIE);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    await bridge.push(HOST, COOKIE.replace('FAKE_SESSION', 'FAKE_SESSION_2'));
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it('tracks domains independently', async () => {
    const { fetchFn, bridge } = setup();
    await bridge.push(HOST, COOKIE);
    await bridge.push('other.example.gov', COOKIE);
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it('does not push without _frontend_session', async () => {
    const { fetchFn, bridge } = setup();
    await bridge.push(HOST, 'a=1; socrata-csrf-token=FAKE_CSRF; x_frontend_session=nope');
    await bridge.push(HOST, '');
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('does not push when cookie exceeds the cap', async () => {
    const { fetchFn, bridge } = setup();
    await bridge.push(HOST, `_frontend_session=${'x'.repeat(MAX_COOKIE_LENGTH)}`);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('does not push when disabled', async () => {
    const { fetchFn, bridge } = setup(false);
    await bridge.push(HOST, COOKIE);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('does not throw on fetch rejection and retries next time', async () => {
    const { fetchFn, bridge } = setup();
    fetchFn.mockRejectedValueOnce(new Error('ECONNREFUSED'));
    await expect(bridge.push(HOST, COOKIE)).resolves.toBeUndefined();
    await bridge.push(HOST, COOKIE);
    expect(fetchFn).toHaveBeenCalledTimes(2);
    await bridge.push(HOST, COOKIE);
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it('does not throw if fetch throws synchronously or isEnabled throws', async () => {
    const bridge = createToolboxBridge({
      fetchFn: () => { throw new Error('boom'); },
      isEnabled: () => true,
    });
    await expect(bridge.push(HOST, COOKIE)).resolves.toBeUndefined();
    const bridge2 = createToolboxBridge({
      fetchFn: jest.fn(),
      isEnabled: () => { throw new Error('boom'); },
    });
    await expect(bridge2.push(HOST, COOKIE)).resolves.toBeUndefined();
  });

  it('does not log the cookie on failure', async () => {
    const spies = [jest.spyOn(console, 'log'), jest.spyOn(console, 'error'), jest.spyOn(console, 'warn')].map((s) =>
      s.mockImplementation(() => {})
    );
    const { fetchFn, bridge } = setup();
    fetchFn.mockRejectedValueOnce(new Error('down'));
    await bridge.push(HOST, COOKIE);
    spies.forEach((s) => expect(s).not.toHaveBeenCalled());
    spies.forEach((s) => s.mockRestore());
  });
});
