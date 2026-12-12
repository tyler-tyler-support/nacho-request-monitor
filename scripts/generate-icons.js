/**
 * Regenerates the extension icons in src/assets (16, 32, 48, 128 px) from one vector design,
 * using system Chrome via puppeteer-core:  node scripts/generate-icons.js
 * The mark matches the sidebar logo: a dark rounded square with a white "NR".
 */
const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer-core');
const { findChrome } = require('./find-chrome');

const SIZES = [16, 32, 48, 128];
const OUT = path.resolve(__dirname, '../src/assets');

const svg = (size) => `
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 128 128">
  <rect width="128" height="128" rx="28" fill="#111827"/>
  <text x="64" y="64" text-anchor="middle" dominant-baseline="central"
        font-family="-apple-system, 'Helvetica Neue', Arial, sans-serif" font-weight="800" font-size="68" fill="#ffffff"
        letter-spacing="-2">NR</text>
</svg>`;

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await puppeteer.launch({ executablePath: findChrome(), headless: true, args: process.env.CI ? ['--no-sandbox'] : [] });
  try {
    const page = await browser.newPage();
    for (const size of SIZES) {
      const dataUrl = await page.evaluate(
        (markup, n) =>
          new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => {
              const canvas = document.createElement('canvas');
              canvas.width = n;
              canvas.height = n;
              const ctx = canvas.getContext('2d');
              ctx.imageSmoothingQuality = 'high';
              ctx.drawImage(img, 0, 0, n, n);
              resolve(canvas.toDataURL('image/png'));
            };
            img.onerror = reject;
            img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`;
          }),
        svg(size),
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
