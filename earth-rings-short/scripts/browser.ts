/**
 * Shared headless-browser harness: starts a Vite server (or uses a running one),
 * launches Chromium with a deterministic software WebGL2 backend (SwiftShader)
 * and exposes the episode render API.
 */
import { createServer, ViteDevServer } from 'vite';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
// Playwright: prefer a local install, fall back to the globally installed one.
function loadPlaywright() {
  try {
    return require('playwright');
  } catch {
    const globalRoot = require('node:child_process').execSync('npm root -g').toString().trim();
    return require(path.join(globalRoot, 'playwright'));
  }
}

export interface RenderOpts {
  subframes: number;
  shutter: number;
}

export async function openEpisode(episode = 'earth-rings', scale = 1, extraQuery = '') {
  const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
  const server: ViteDevServer = await createServer({ root, logLevel: 'warn', server: { port: 0 } });
  await server.listen();
  const addr = server.resolvedUrls?.local[0] ?? 'http://127.0.0.1:5199/';
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch({
    args: [
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist',
      '--disable-gpu-watchdog',
      '--disable-renderer-backgrounding',
      '--js-flags=--max-old-space-size=8192',
    ],
  });
  const page = await browser.newPage({ viewport: { width: 540, height: 960 } });
  page.on('console', (m: { type(): string; text(): string }) => {
    if (m.type() === 'error' || m.type() === 'warning') console.log(`[browser:${m.type()}]`, m.text().slice(0, 2000));
  });
  page.on('pageerror', (e: Error) => console.log('[pageerror]', e.message));
  page.setDefaultTimeout(0);
  await page.goto(`${addr}?episode=${episode}&scale=${scale}${extraQuery}`);
  const info = await page.evaluate(() => window.__whatif.ready);
  return {
    info: info as { meta: { width: number; height: number; fps: number; duration: number; renderWidth: number; renderHeight: number; title: string; id: string }; audio: unknown[]; text: unknown[] },
    async render(frame: number, opts: RenderOpts): Promise<Buffer> {
      const b64: string = await page.evaluate(([f, o]: [number, RenderOpts]) => window.__whatif.renderAndRead(f, o), [frame, opts] as [number, RenderOpts]);
      return Buffer.from(b64, 'base64');
    },
    async evaluate<T>(fn: (arg: any) => T, arg?: unknown): Promise<T> {
      return page.evaluate(fn, arg);
    },
    async close() {
      await browser.close();
      await server.close();
    },
  };
}
