// Captures the simulator: one image per scenario and per theme, in shots/. Run with `pnpm shot`.
//
// It builds the page, serves it, opens it in a Chromium that is already on the machine and
// clicks through the page's own toolbar. A scenario added to sim/scenarios needs nothing here.
//
// CHROME_PATH   the browser to use (default: /usr/bin/chromium-headless-shell)
// SHOT_SCALE    device scale factor of the images (default: 1)

import { mkdir, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { buildSimulator } from './build.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const shots = join(root, 'shots');
const chromePath = process.env.CHROME_PATH ?? '/usr/bin/chromium-headless-shell';
const scale = Number(process.env.SHOT_SCALE ?? '1');

const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.map': 'application/json',
};

async function serve(directory: string): Promise<{ url: string; close: () => Promise<void> }> {
  const server = createServer((request, response) => {
    const path = normalize(decodeURIComponent((request.url ?? '/').split('?')[0] ?? '/'));
    const file = join(directory, path === '/' ? 'index.html' : path);
    if (!file.startsWith(directory)) {
      response.writeHead(403).end();
      return;
    }
    readFile(file).then(
      (content) => response.writeHead(200, { 'content-type': CONTENT_TYPES[extname(file)] ?? 'application/octet-stream' }).end(content),
      () => response.writeHead(404).end(),
    );
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}/`,
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
}

const directory = await buildSimulator();
await rm(shots, { recursive: true, force: true });
await mkdir(shots, { recursive: true });

const server = await serve(directory);
const browser = await chromium.launch({ executablePath: chromePath, args: ['--no-sandbox'] });
const problems: string[] = [];
const written: string[] = [];

try {
  const page = await browser.newPage({ viewport: { width: 1320, height: 880 }, deviceScaleFactor: scale, reducedMotion: 'reduce' });
  page.on('pageerror', (error) => problems.push(`page error: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(`console error: ${message.text()}`);
  });
  page.on('requestfailed', (request) => problems.push(`request failed: ${request.url()}`));

  await page.goto(server.url);
  const scenarios = await page.locator('[data-scenario]').evaluateAll((buttons) => buttons.map((button) => button.getAttribute('data-scenario') ?? ''));
  const themes = await page.locator('[data-theme-option]').evaluateAll((buttons) => buttons.map((button) => button.getAttribute('data-theme-option') ?? ''));
  if (scenarios.length === 0) problems.push('the simulator lists no scenario');

  for (const scenario of scenarios) {
    await page.locator(`[data-scenario="${scenario}"]`).click();
    for (const theme of themes) {
      await page.locator(`[data-theme-option="${theme}"]`).click();
      await page.waitForFunction(
        ([id, wanted]) =>
          document.body.dataset.ready === id && document.body.dataset.pending !== '1' && document.documentElement.dataset.theme === wanted,
        [scenario, theme] as const,
      );
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      const file = join(shots, `${scenario}.${theme}.png`);
      await page.locator('#workbench').screenshot({ path: file, animations: 'disabled' });
      written.push(file);
    }
  }
} finally {
  await browser.close();
  await server.close();
}

for (const file of written) console.log(file.slice(root.length + 1));
if (problems.length > 0) {
  console.error(`\n${problems.length} problem(s) while capturing:`);
  for (const problem of new Set(problems)) console.error(`- ${problem}`);
  process.exitCode = 1;
} else {
  console.log(`\n${written.length} image(s) in shots/`);
}
