import fs from 'fs';
import path from 'path';

// Every `chrome.runtime.sendMessage({ type })` in the app must have a handler in the
// background service worker, otherwise the message is a silent no-op (#8: `mergeCaseData`).
const SRC = path.resolve(__dirname, '..');

const walk = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === '__tests__' || e.name === 'web' ? [] : walk(p);
    return /\.(ts|tsx|js)$/.test(e.name) && !/\.test\.|setupTests/.test(e.name) ? [p] : [];
  });

const sentTypes = (): Map<string, string[]> => {
  const sent = new Map<string, string[]>();
  for (const file of walk(SRC)) {
    const text = fs.readFileSync(file, 'utf8');
    for (const m of text.matchAll(/sendMessage\(\s*\{\s*type:\s*['"]([^'"]+)['"]/g)) {
      sent.set(m[1], [...(sent.get(m[1]) ?? []), path.relative(SRC, file)]);
    }
  }
  return sent;
};

const handledTypes = (): Set<string> => {
  const text = fs.readFileSync(path.join(SRC, 'background/background.ts'), 'utf8');
  return new Set([...text.matchAll(/message\.type\s*===\s*['"]([^'"]+)['"]/g)].map((m) => m[1]));
};

describe('runtime messages', () => {
  it('finds the messages the app sends and the ones the background handles', () => {
    expect(sentTypes().has('refreshSocrataCases')).toBe(true);
    expect(handledTypes().has('refreshSocrataCases')).toBe(true);
  });

  it('has a background handler for every message type that is sent', () => {
    const handled = handledTypes();
    const unhandled = [...sentTypes()].filter(([type]) => !handled.has(type)).map(([type, files]) => `${type} (sent from ${files.join(', ')})`);
    expect(unhandled).toEqual([]);
  });
});
