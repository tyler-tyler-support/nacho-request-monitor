/**
 * Regenerates the extension icons in src/assets (16, 32, 48, 128 px) from the project artwork,
 * using system Chrome via puppeteer-core:  node scripts/generate-icons.js
 * The artwork (scripts/icon-source.png, 512x512) is the nacho chip with a magnifying glass from the
 * original extension (../nacho-request/icons/nacho-requests.png), scaled down.
 */
const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer-core');
const { findChrome } = require('./find-chrome');

const SIZES = [16, 32, 48, 128];
const OUT = path.resolve(__dirname, '../src/assets');
const SOURCE = path.resolve(__dirname, 'icon-source.png');

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await puppeteer.launch({ executablePath: findChrome(), headless: true, args: process.env.CI ? ['--no-sandbox'] : [] });
  try {
    const page = await browser.newPage();
    for (const size of SIZES) {
      const dataUrl = await page.evaluate(
        (b64, n) =>
          new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => {
              // Halve repeatedly (smooth at each step) until the target size: better quality than one big jump.
              let current = img;
              let width = img.width;
              while (width / 2 > n) {
                width = Math.round(width / 2);
                const step = document.createElement('canvas');
                step.width = width;
                step.height = width;
                const sctx = step.getContext('2d');
                sctx.imageSmoothingQuality = 'high';
                sctx.drawImage(current, 0, 0, width, width);
                current = step;
              }
              const canvas = document.createElement('canvas');
              canvas.width = n;
              canvas.height = n;
              const ctx = canvas.getContext('2d');
              ctx.imageSmoothingQuality = 'high';
              ctx.drawImage(current, 0, 0, n, n);
              resolve(canvas.toDataURL('image/png'));
            };
            img.onerror = reject;
            img.src = `data:image/png;base64,${b64}`;
          }),
        fs.readFileSync(SOURCE).toString('base64'),
        size
      );
      const file = path.join(OUT, `icon-${size}.png`);
      fs.writeFileSync(file, Buffer.from(dataUrl.split(',')[1], 'base64'));
      console.log('wrote', path.relative(process.cwd(), file));
    }
  } finally {
    await browser.close();
  }
})();
