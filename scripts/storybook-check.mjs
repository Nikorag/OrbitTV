#!/usr/bin/env node
/**
 * Runs every story of the built Storybook (storybook-static/) in a real browser:
 *   1. the story must render and its `play` interaction test must pass
 *   2. a screenshot is compared with the approved baseline in test/visual/baselines
 *
 *   npm run build-storybook && npm run test:stories            compare
 *   npm run test:stories -- --update                            approve the current look as the new baseline
 *   npm run test:stories -- --only=atoms-t                      only story ids starting with this
 *
 * CHROME_PATH points at a Chrome/Chromium binary; without it Playwright's own Chromium is used.
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { PNG } from 'pngjs';
import pixelmatch from 'pixelmatch';

const root = path.resolve('storybook-static');
const base = path.resolve('test/visual/baselines');
const diffDir = path.resolve('test/visual/diff');
const update = process.argv.includes('--update');
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7);
const GIVE_UP_AFTER = 5; // stories in a row that never render: the build itself is broken, so don't wait 20s for each
const MAX_DIFF_RATIO = 0.001; // share of pixels allowed to differ (anti-aliasing noise)

if (!fs.existsSync(root)) { console.error('storybook-static/ not found: run `npm run build-storybook` first.'); process.exit(2); }

const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg' };
const server = http.createServer((req, res) => {
  const p = path.join(root, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.statusCode = 404; return res.end(); }
  res.setHeader('Content-Type', types[path.extname(p)] ?? 'application/octet-stream');
  fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(0, r));
const url = `http://localhost:${server.address().port}`;

const index = JSON.parse(fs.readFileSync(path.join(root, 'index.json'), 'utf8'));
const ids = Object.values(index.entries).filter((e) => e.type === 'story' && (!only || e.id.startsWith(only))).map((e) => e.id);

fs.mkdirSync(base, { recursive: true });
fs.rmSync(diffDir, { recursive: true, force: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--font-render-hinting=none', '--disable-lcd-text'] });
const failures = [];
let updated = 0;
let unrendered = 0;

for (const id of ids) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  await page.exposeFunction('__report', (event, detail) => { page.__result ??= { event, detail }; });
  await page.addInitScript(() => {
    const t = setInterval(() => {
      const ch = window.__STORYBOOK_ADDONS_CHANNEL__;
      if (!ch) return;
      clearInterval(t);
      for (const e of ['storyRendered', 'playFunctionThrewException', 'storyThrewException', 'storyErrored']) ch.on(e, (a) => window.__report(e, String((a && (a.message || a.title)) || '')));
    }, 0);
  });
  await page.goto(`${url}/iframe.html?id=${id}&viewMode=story`);
  const start = Date.now();
  while (!page.__result && Date.now() - start < 20000) await page.waitForTimeout(50);
  const result = page.__result;
  if (!result || result.event !== 'storyRendered') {
    failures.push(`${id}: ${result ? `${result.event} ${result.detail}` : 'did not render within 20s'}`);
    await page.close();
    unrendered = result ? 0 : unrendered + 1;
    if (unrendered === GIVE_UP_AFTER) {
      console.error(`${GIVE_UP_AFTER} stories in a row did not render, so the rest were not run. Look for errors in the Storybook build above; mismatched @storybook/* versions are a likely cause.`);
      break;
    }
    continue;
  }
  unrendered = 0;
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(250);
  const box = await page.locator('#storybook-root > *').first().boundingBox();
  const shot = await page.screenshot({ clip: { x: 0, y: 0, width: 1280, height: Math.min(720, Math.max(120, Math.ceil((box?.y ?? 0) + (box?.height ?? 0)))) } });
  await page.close();

  const file = path.join(base, `${id}.png`);
  if (update) { fs.writeFileSync(file, shot); updated++; continue; }
  if (!fs.existsSync(file)) { failures.push(`${id}: no baseline (run with --update and review the image)`); fs.mkdirSync(diffDir, { recursive: true }); fs.writeFileSync(path.join(diffDir, `${id}.actual.png`), shot); continue; }
  const a = PNG.sync.read(fs.readFileSync(file)), b = PNG.sync.read(shot);
  if (a.width !== b.width || a.height !== b.height) { failures.push(`${id}: size changed ${a.width}x${a.height} -> ${b.width}x${b.height}`); fs.mkdirSync(diffDir, { recursive: true }); fs.writeFileSync(path.join(diffDir, `${id}.png`), shot); continue; }
  const diff = new PNG({ width: a.width, height: a.height });
  const n = pixelmatch(a.data, b.data, diff.data, a.width, a.height, { threshold: 0.1 });
  if (n / (a.width * a.height) > MAX_DIFF_RATIO) {
    failures.push(`${id}: ${n} pixels differ`);
    fs.mkdirSync(diffDir, { recursive: true });
    fs.writeFileSync(path.join(diffDir, `${id}.png`), PNG.sync.write(diff));
    fs.writeFileSync(path.join(diffDir, `${id}.actual.png`), shot);
  }
}
await browser.close();
server.close();
if (update) console.log(`Updated ${updated} baselines in test/visual/baselines.`);
if (failures.length) { console.error(`\n${failures.length} of ${ids.length} stories failed:\n- ${failures.join('\n- ')}`); process.exit(1); }
console.log(`${ids.length} stories rendered, interactions passed${update ? '' : ', visuals match the baselines'}.`);
