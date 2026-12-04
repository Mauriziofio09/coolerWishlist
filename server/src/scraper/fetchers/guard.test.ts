import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import { isPublicAddress } from './guard.ts';
import { download } from './http.ts';

let hits = 0;
const server = http.createServer((_req, res) => {
  hits++;
  res.end('internal');
});
before(() => new Promise<void>((resolve) => server.listen(0, resolve)));
after(() => server.close());

test('tells public from private addresses', () => {
  for (const ip of ['1.1.1.1', '172.32.0.1', '2606:4700:4700::1111']) {
    assert.equal(isPublicAddress(ip), true, ip);
  }
  for (const ip of [
    ...['127.0.0.1', '10.1.2.3', '172.17.0.1', '192.168.1.1', '169.254.169.254', '0.0.0.0'],
    ...['::1', '::', 'fe80::1', 'fd00::1', '::ffff:127.0.0.1', '64:ff9b::7f00:1', '2002:7f00:1::'],
  ]) {
    assert.equal(isPublicAddress(ip), false, ip);
  }
});

test('never connects to a private address, however it is written', async () => {
  const { port } = server.address() as AddressInfo;
  for (const host of ['127.0.0.1', 'localhost', '[::1]', '[::ffff:127.0.0.1]', '2130706433']) {
    await assert.rejects(
      download(`http://${host}:${port}/`, { accept: '*/*', maxBytes: 1000 }),
      /private address/,
      host,
    );
  }
  assert.equal(hits, 0);
});
