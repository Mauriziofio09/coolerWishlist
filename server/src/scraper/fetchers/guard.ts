// Keeps links from reaching the server's own network (SSRF).
import dns from 'node:dns';
import { BlockList, isIP, type LookupFunction } from 'node:net';
import { ScrapeError } from '../types.ts';

const blocked = new BlockList();
for (const range of [
  '0.0.0.0/8',
  '10.0.0.0/8',
  '100.64.0.0/10',
  '127.0.0.0/8',
  '169.254.0.0/16',
  '172.16.0.0/12',
  '192.0.0.0/24',
  '192.168.0.0/16',
  '198.18.0.0/15',
  '224.0.0.0/3',
]) {
  const [address, prefix] = range.split('/');
  blocked.addSubnet(address!, Number(prefix));
}
// These IPv6 ranges can wrap a private IPv4 address.
blocked.addSubnet('2002::', 16, 'ipv6');
blocked.addSubnet('2001::', 32, 'ipv6');
const publicIpv6 = new BlockList();
publicIpv6.addSubnet('2000::', 3, 'ipv6');

export function isPublicAddress(address: string): boolean {
  if (isIP(address) === 4) return !blocked.check(address);
  return publicIpv6.check(address, 'ipv6') && !blocked.check(address, 'ipv6');
}

const refuse = () => new ScrapeError("This link points to a private address, so it can't be read.");

/** Throws if the host is written as a private IP address. Names are checked in `publicLookup`. */
export function checkHost(host: string) {
  const address = host.replace(/^\[|\]$/g, '');
  if (isIP(address) && !isPublicAddress(address)) throw refuse();
}

/** Checks the address that's really connected to, so a changing DNS answer can't get around it. */
export const publicLookup: LookupFunction = (hostname, options, callback) => {
  dns.lookup(hostname, { ...options, all: true }, (error, addresses) => {
    const first = addresses?.[0];
    if (error || !first) return callback(error ?? refuse(), '');
    if (!addresses.every(({ address }) => isPublicAddress(address))) return callback(refuse(), '');
    if (options.all) callback(null, addresses);
    else callback(null, first.address, first.family);
  });
};
