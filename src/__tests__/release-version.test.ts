// #20: a release tag must match the extension's manifest version, or the published zip would be mislabelled.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { checkReleaseTag } = jest.requireActual('../../scripts/check-release-version.js') as {
  checkReleaseTag: (tag: string, manifestVersion: string) => { ok: boolean; message: string };
};

describe('checkReleaseTag', () => {
  it.each([
    ['v0.1.0', '0.1.0'],
    ['v1.2.3', '1.2.3'],
    ['v10.20.30', '10.20.30'],
  ])('accepts %s for manifest version %s', (tag, version) => {
    expect(checkReleaseTag(tag, version)).toMatchObject({ ok: true });
  });

  it.each([
    ['v0.1.1', '0.1.0'],
    ['v0.1.0', '0.1.1'],
    ['v1.0.0', '0.9.9'],
  ])('rejects %s when the manifest says %s, naming both', (tag, version) => {
    const result = checkReleaseTag(tag, version);
    expect(result.ok).toBe(false);
    expect(result.message).toContain(tag);
    expect(result.message).toContain(version);
  });

  it.each(['0.1.0', 'release-1', 'v0.1', 'v0.1.0-rc1', 'V0.1.0', ''])('rejects the malformed tag %j', (tag) => {
    expect(checkReleaseTag(tag, '0.1.0').ok).toBe(false);
  });
});
