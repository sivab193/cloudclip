import puppeteer from 'puppeteer-core';
import { mkdirSync, rmSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';

// Any Chromium will do; Edge ships with Windows so it needs no extra download.
const EDGE = process.env.CHROME ||
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PAGE = path.join(path.dirname(fileURLToPath(import.meta.url)), 'reel-overlays.html');
const OUT = process.argv[2] || './frames';
const FPS = 30;
const noscrim = process.argv.includes('--noscrim');

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const url = pathToFileURL(PAGE).href + '?record=1&bg=transparent' + (noscrim ? '&noscrim=1' : '');
console.log('page :', url);

const browser = await puppeteer.launch({
  executablePath: EDGE,
  headless: true,
  args: ['--force-device-scale-factor=1', '--hide-scrollbars', '--disable-lcd-text']
});
const page = await browser.newPage();
await page.setViewport({ width: 1080, height: 1920, deviceScaleFactor: 1 });
await page.goto(url, { waitUntil: 'load' });
await page.waitForFunction('window.REEL && window.REEL.ready !== false');

// the page paints an opaque backdrop for on-screen use; strip it so alpha survives
await page.addStyleTag({ content: 'html,body{background:transparent !important}#bg{background:none !important}' });

const DUR = await page.evaluate(() => window.REEL.DUR);
const total = Math.round(DUR * FPS);
console.log(`frames: ${total} (${DUR}s @ ${FPS}fps)${noscrim ? ' — no scrim' : ''}`);

const t0 = Date.now();
for (let i = 0; i < total; i++) {
  await page.evaluate(t => window.REEL.seek(t), i / FPS);
  await page.screenshot({
    path: path.join(OUT, 'f' + String(i).padStart(5, '0') + '.png'),
    omitBackground: true,
    clip: { x: 0, y: 0, width: 1080, height: 1920 }
  });
  if (i % 60 === 0 || i === total - 1) {
    const el = (Date.now() - t0) / 1000;
    const eta = i ? (el / i) * (total - i) : 0;
    console.log(`  ${String(i + 1).padStart(4)}/${total}  ${el.toFixed(0)}s elapsed, ~${eta.toFixed(0)}s left`);
  }
}
await browser.close();
console.log(`done in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
