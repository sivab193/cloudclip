import { cpSync, mkdirSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const app = fileURLToPath(new URL('..', import.meta.url));
const dist = resolve(app, 'dist');
rmSync(dist, { recursive: true, force: true });
mkdirSync(dist);
cpSync(resolve(app, 'web'), dist, { recursive: true });
const footer = readFileSync(resolve(app, 'scripts/footer.html'), 'utf8');
for (const page of ['index.html', 'privacy/index.html', 'delete-account/index.html']) {
  const path = resolve(dist, page);
  const prefix = page === 'index.html' ? './' : '../';
  const html = readFileSync(path, 'utf8');
  if (!html.includes('<!-- site-footer -->')) throw new Error('Missing footer in ' + page);
  writeFileSync(path, html.replace('<!-- site-footer -->', footer.replaceAll('{{root}}', prefix)));
}
for (const file of ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png', 'og-image.png']) {
  cpSync(resolve(app, 'public', file), resolve(dist, file));
}
console.log('Static CloudClip site built in app/dist');
