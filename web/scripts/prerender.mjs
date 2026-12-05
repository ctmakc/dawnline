// Build step: dist/index.html gets the server-rendered App inside <div id="root">.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const dist = resolve('dist');
const { render } = await import(pathToFileURL(resolve('dist-ssr/prerender.js')).href);
const html = render();
const file = resolve(dist, 'index.html');
const page = readFileSync(file, 'utf8');
if (!page.includes('<div id="root"></div>')) throw new Error('prerender: empty #root not found');
let out = page.replace('<div id="root"></div>', `<div id="root">${html}</div>`);
// the 20 KB stylesheet goes inline: one request less before the first paint
out = out.replace(/<link rel="stylesheet"[^>]*href="(\/assets\/[^"]+\.css)"[^>]*>/, (m, href) => {
  const css = readFileSync(resolve(dist, '.' + href), 'utf8');
  return `<style>${css}</style>`;
});
writeFileSync(file, out);
console.log(`prerender: ${html.length} chars into dist/index.html`);
