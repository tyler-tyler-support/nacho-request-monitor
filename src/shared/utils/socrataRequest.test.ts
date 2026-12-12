import { parseSocrataRequest } from './socrataRequest';

// These cases encode the behavior shipped in the service worker (background.ts), which is what users see.
const parse = (url: string, method = 'GET', status = 200) => parseSocrataRequest(url, method, status);
const H = 'https://data.example.gov';

describe('parseSocrataRequest', () => {
  describe('apiVersion', () => {
    it.each([
      [`${H}/api/v3/views/abcd-1234/query.json`, 'v3'],
      [`${H}/resource/abcd-1234.json`, 'v2.1'],
      [`${H}/api/views/abcd-1234/rows.json`, 'v2.0'],
      [`${H}/api/catalog/v1?domains=data.example.gov`, 'unknown'],
    ])('%s -> %s', (url, expected) => {
      expect(parse(url).apiVersion).toBe(expected);
    });
  });

  describe('resourceType', () => {
    it.each([
      [`${H}/api/v3/views/abcd-1234/query.json`, 'query'],
      [`${H}/api/views/abcd-1234/export.csv`, 'export'],
      [`${H}/api/views/abcd-1234/rows.csv`, 'data'],
      [`${H}/resource/abcd-1234.json`, 'data'],
      [`${H}/api/views/abcd-1234`, 'view'],
      [`${H}/api/catalog/v1`, 'catalog'],
      [`${H}/api/publishing/v1/revision/abcd-1234`, 'publish'],
      [`${H}/somewhere/else`, 'other'],
    ])('%s -> %s', (url, expected) => {
      expect(parse(url).resourceType).toBe(expected);
    });
  });

  describe('operation', () => {
    it.each([
      ['GET', `${H}/api/views/abcd-1234`, 'read'],
      ['POST', `${H}/api/v3/views/abcd-1234/query.json`, 'query'],
      ['POST', `${H}/api/views`, 'create'],
      ['PUT', `${H}/api/views/abcd-1234`, 'update'],
      ['PATCH', `${H}/api/views/abcd-1234`, 'update'],
      ['DELETE', `${H}/api/views/abcd-1234`, 'delete'],
    ])('%s %s -> %s', (method, url, expected) => {
      expect(parse(url, method).operation).toBe(expected);
    });
  });

  describe('format', () => {
    it.each([
      [`${H}/api/views/abcd-1234/rows.csv`, 'csv'],
      [`${H}/resource/abcd-1234.geojson`, 'geojson'],
      [`${H}/resource/abcd-1234.rdf`, 'rdf'],
      [`${H}/resource/abcd-1234.json`, 'json'],
      [`${H}/api/views/abcd-1234`, 'json'], // no extension defaults to json
    ])('%s -> %s', (url, expected) => {
      expect(parse(url).format).toBe(expected);
    });
  });

  describe('errorCategory', () => {
    it.each([
      [200, null],
      [301, null],
      [401, 'auth'],
      [403, 'auth'],
      [429, 'rate-limit'],
      [404, 'client'],
      [418, 'client'],
      [500, 'server'],
      [503, 'server'],
    ])('status %s -> %s', (status, expected) => {
      expect(parse(`${H}/api/views/abcd-1234`, 'GET', status).errorCategory).toBe(expected);
    });
  });

  it('falls back to safe defaults for an invalid URL', () => {
    expect(parseSocrataRequest('not a url', 'GET', 500)).toEqual({
      apiVersion: 'unknown',
      resourceType: 'other',
      operation: 'read',
      format: 'json',
      errorCategory: null,
    });
  });
});
