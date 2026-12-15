import { updateHealth, scraperHealthKey, ScraperHealth } from './scraperHealth';

const t1 = '2026-01-01T00:00:00.000Z';
const t2 = '2026-01-01T00:01:00.000Z';

const res = (entries: Record<string, number>) =>
  Object.entries(entries).map(([selector, matches]) => ({ selector, matches }));

describe('updateHealth', () => {
  const primary = ['row'];

  it('records success when a primary selector matches and clears failures', () => {
    const h = updateHealth(undefined, res({ row: 3, cell: 0 }), primary, t1);
    expect(h.lastSuccess).toBe(t1);
    expect(h.lastChecked).toBe(t1);
    expect(h.matched).toEqual(['row']);
    expect(h.failed).toEqual(['cell']);
    expect(h.failedSinceSuccess).toEqual([]);
  });

  it('accumulates failing selectors since the last success when primary stops matching', () => {
    const ok = updateHealth(undefined, res({ row: 3, cell: 1 }), primary, t1);
    const bad = updateHealth(ok, res({ row: 0, cell: 0 }), primary, t2);
    expect(bad.lastSuccess).toBe(t1);
    expect(bad.lastChecked).toBe(t2);
    expect(bad.failedSinceSuccess).toEqual(['row', 'cell']);
  });

  it('keeps a stable, de-duplicated failure list across repeated failures', () => {
    let h: ScraperHealth | undefined = updateHealth(undefined, res({ row: 1 }), primary, t1);
    h = updateHealth(h, res({ row: 0 }), primary, t2);
    h = updateHealth(h, res({ row: 0 }), primary, t2);
    expect(h.failedSinceSuccess).toEqual(['row']);
  });

  it('treats any primary match as success', () => {
    const h = updateHealth(undefined, res({ a: 0, b: 2 }), ['a', 'b'], t1);
    expect(h.lastSuccess).toBe(t1);
  });

  it('never succeeded: lastSuccess stays undefined', () => {
    const h = updateHealth(undefined, res({ row: 0 }), primary, t1);
    expect(h.lastSuccess).toBeUndefined();
    expect(h.failedSinceSuccess).toEqual(['row']);
  });

  it('ignores a failure within the grace window of a recent success (another frame is healthy)', () => {
    const ok = updateHealth(undefined, res({ row: 1 }), primary, t1);
    const other = updateHealth(ok, res({ row: 0, cell: 0 }), primary, t2, 70_000);
    expect(other.lastSuccess).toBe(t1);
    expect(other.lastChecked).toBe(t2);
    expect(other.failedSinceSuccess).toEqual([]);
    expect(other.failed).toEqual([]);
    expect(other.matched).toEqual(['row']);
  });

  it('records the failure once the grace window has passed', () => {
    const ok = updateHealth(undefined, res({ row: 1 }), primary, t1);
    const late = updateHealth(ok, res({ row: 0 }), primary, '2026-01-01T00:05:00.000Z', 70_000);
    expect(late.failedSinceSuccess).toEqual(['row']);
  });
});

describe('scraperHealthKey', () => {
  it('uses one storage key per scraper so scrapers never overwrite each other', () => {
    expect(scraperHealthKey('zendesk')).toBe('scraperHealth:zendesk');
  });
});
