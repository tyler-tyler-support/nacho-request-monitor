import fs from 'fs';
import path from 'path';

// #19: without icons Chrome shows the default puzzle-piece, and the Web Store requires them.
const SRC = path.resolve(__dirname, '..');
const manifest = JSON.parse(fs.readFileSync(path.join(SRC, 'manifest.json'), 'utf8'));
const SIZES = [16, 32, 48, 128];

const pngSize = (file: string) => {
  const buf = fs.readFileSync(file);
  expect(buf.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a'); // PNG signature
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) }; // IHDR
};

describe('manifest icons', () => {
  it.each(SIZES)('declares a %ipx icon that exists and has exactly that size', (size) => {
    const rel: string | undefined = manifest.icons?.[String(size)];
    expect(rel).toBeDefined();
    const file = path.join(SRC, rel as string);
    expect(fs.existsSync(file)).toBe(true);
    expect(pngSize(file)).toEqual({ width: size, height: size });
  });

  it('uses the same icons for the toolbar button', () => {
    for (const size of SIZES) {
      expect(manifest.action?.default_icon?.[String(size)]).toBe(manifest.icons[String(size)]);
    }
  });

  it('ships icons through the webpack asset copy (src/assets -> dist/assets)', () => {
    const webpack = fs.readFileSync(path.resolve(SRC, '../webpack.config.js'), 'utf8');
    expect(webpack).toMatch(/from: 'src\/assets', to: 'assets'/);
    for (const size of SIZES) expect(manifest.icons[String(size)]).toMatch(/^assets\//);
  });
});
