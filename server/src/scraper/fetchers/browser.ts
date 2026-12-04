// Optional: loads pages in headless Chromium, for shops that build them with JavaScript.
// It doesn't hide that it's automated, so shops that refuse robots can still refuse it.
import http from 'node:http';
import net, { type AddressInfo } from 'node:net';
import type { Page } from '../types.ts';
import { ScrapeError } from '../types.ts';
import { checkHost, publicLookup } from './guard.ts';
import { checkStatus } from './http.ts';

/** Chromium resolves names itself, so all its traffic goes through this checking proxy. */
async function startProxy() {
  const proxy = http.createServer((_req, res) => void res.writeHead(403).end());
  proxy.on('connect', (req, client, head) => {
    client.on('error', () => {});
    const { hostname, port } = new URL(`https://${req.url}`);
    try {
      if (port && port !== '443') throw new Error('Only HTTPS is allowed');
      checkHost(hostname);
    } catch {
      return void client.end('HTTP/1.1 403 Forbidden\r\n\r\n');
    }
    const upstream = net.connect({ host: hostname, port: 443, lookup: publicLookup }, () => {
      client.write('HTTP/1.1 200 Connection Established\r\n\r\n');
      upstream.write(head);
      upstream.pipe(client).pipe(upstream);
    });
    upstream.on('error', () => client.destroy());
    client.on('close', () => upstream.destroy());
  });
  await new Promise<void>((resolve) => proxy.listen(0, '127.0.0.1', resolve));
  return proxy;
}

export async function fetchWithBrowser(
  url: string,
  cookies: Record<string, string> = {},
): Promise<Page> {
  const { chromium } = await import('playwright-core');
  const proxy = await startProxy();
  try {
    const { port } = proxy.address() as AddressInfo;
    const browser = await chromium.launch({
      proxy: { server: `http://127.0.0.1:${port}`, bypass: '<-loopback>' },
    });
    try {
      const context = await browser.newContext({ locale: 'de-CH', timezoneId: 'Europe/Zurich' });
      await context.addCookies(
        Object.entries(cookies).map(([name, value]) => ({ name, value, url })),
      );
      const page = await context.newPage();
      const response = await page.goto(url, { waitUntil: 'load', timeout: 30_000 });
      if (response) checkStatus(response.status());
      return { html: await page.content(), url: page.url() };
    } finally {
      await browser.close();
    }
  } catch (error) {
    if (error instanceof ScrapeError) throw error;
    throw new ScrapeError("The headless browser couldn't load the page.", { cause: error });
  } finally {
    proxy.close();
    proxy.closeAllConnections();
  }
}
