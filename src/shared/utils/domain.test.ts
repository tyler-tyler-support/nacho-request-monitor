import { normalizeHostname } from './domain';

describe('normalizeHostname (denylist entries)', () => {
  it.each([
    ['demo.data.socrata.com', 'demo.data.socrata.com'],
    ['  Demo.Data.Socrata.COM  ', 'demo.data.socrata.com'],
    ['https://demo.data.socrata.com/api/views/abcd-1234?x=1', 'demo.data.socrata.com'],
    ['http://demo.data.socrata.com:8080/path', 'demo.data.socrata.com'],
    ['demo.data.socrata.com:8443', 'demo.data.socrata.com'],
    ['demo.data.socrata.com/', 'demo.data.socrata.com'],
    ['localhost', 'localhost'],
  ])('%s -> %s', (input, expected) => {
    expect(normalizeHostname(input)).toBe(expected);
  });

  it.each(['', '   ', 'not a host', 'exa mple.com', 'bad_host!.com', '.com', 'a..b', 'https://'])(
    'rejects %j',
    (input) => {
      expect(normalizeHostname(input)).toBeNull();
    }
  );
});
