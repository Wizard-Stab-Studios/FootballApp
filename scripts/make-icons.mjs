// Renders the PNG app icons from an inline SVG using the preinstalled Chromium (Playwright).
// Run: node scripts/make-icons.mjs
import { chromium } from 'playwright';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const svg = (pad) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <radialGradient id="bg1" cx="0" cy="0" r="1.2"><stop offset="0" stop-color="#7b1fa2"/><stop offset="1" stop-color="#7b1fa2" stop-opacity="0"/></radialGradient>
    <radialGradient id="bg2" cx="1" cy="0" r="1.1"><stop offset="0" stop-color="#0b6c86"/><stop offset="1" stop-color="#0b6c86" stop-opacity="0"/></radialGradient>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#00ff87"/><stop offset="1" stop-color="#04f5ff"/></linearGradient>
  </defs>
  <rect width="512" height="512" fill="#170b2e"/><rect width="512" height="512" fill="url(#bg1)"/><rect width="512" height="512" fill="url(#bg2)"/>
  <g transform="translate(${pad} ${pad}) scale(${(512 - pad * 2) / 512})">
    <path d="M256 56 96 116v112c0 100 70 170 160 208 90-38 160-108 160-208V116z" fill="#1c0f33" stroke="url(#g)" stroke-width="18" stroke-linejoin="round"/>
    <g fill="none" stroke="url(#g)" stroke-width="16" stroke-linejoin="round" stroke-linecap="round">
      <path d="m256 170 56 42-21 66h-70l-21-66z"/><path d="M256 170v-40M312 212l40-14M291 278l26 40M221 278l-26 40M200 212l-40-14"/>
    </g>
    <text x="256" y="400" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="64" fill="#f6f3ff">XI</text>
  </g>
</svg>`;

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const page = await browser.newPage();
for (const [file, size, pad] of [
  ['icon-192.png', 192, 0],
  ['icon-512.png', 512, 0],
  ['icon-maskable-512.png', 512, 70],
  ['apple-touch-icon.png', 180, 20],
]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0">${svg(pad).replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`);
  await page.screenshot({ path: path.join(root, 'icons', file), omitBackground: false });
  console.log('wrote', file);
}
await browser.close();
