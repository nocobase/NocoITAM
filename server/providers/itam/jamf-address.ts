import type { LookupAddress } from 'node:dns';
import { lookup } from 'node:dns/promises';
import { BlockList, isIP } from 'node:net';
import { Agent } from 'undici';

import { BusinessRuleError } from './errors.js';

// Keep the private ranges separate from addresses forbidden to both sources.
// Separate families prevent mapped IPv4 from matching the IPv6 exception.
const privateV4 = new BlockList();
privateV4.addSubnet('10.0.0.0', 8);
privateV4.addSubnet('172.16.0.0', 12);
privateV4.addSubnet('192.168.0.0', 16);
const privateV6 = new BlockList();
privateV6.addSubnet('fc00::', 7, 'ipv6');

// Special-purpose networks (IANA registries), multicast and platform services.
const excluded = new BlockList();
for (const [network, bits] of [
  ['0.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['168.63.129.16', 32],
  ['169.254.0.0', 16],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.31.196.0', 24],
  ['192.52.193.0', 24],
  ['192.88.99.0', 24],
  ['192.175.48.0', 24],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 3],
] as const)
  excluded.addSubnet(network, bits);
const globalV6 = new BlockList();
globalV6.addSubnet('2000::', 3, 'ipv6');
excluded.addSubnet('2001::', 23, 'ipv6');
excluded.addSubnet('2001:db8::', 32, 'ipv6');
excluded.addSubnet('2002::', 16, 'ipv6');
excluded.addSubnet('2620:4f:8000::', 48, 'ipv6');
excluded.addSubnet('3fff::', 20, 'ipv6');
// The EC2 metadata endpoint is inside the unique local range.
excluded.addSubnet('fd00:ec2::', 64, 'ipv6');

export type JamfOrigin = 'config' | 'settings';

function addressScope({
  address,
  family,
}: LookupAddress): 'public' | 'private' | 'blocked' {
  if (family !== isIP(address)) return 'blocked';
  if (family === 4)
    return excluded.check(address)
      ? 'blocked'
      : privateV4.check(address)
        ? 'private'
        : 'public';
  if (family !== 6 || excluded.check(address, 'ipv6')) return 'blocked';
  if (privateV6.check(address, 'ipv6')) return 'private';
  return globalV6.check(address, 'ipv6') ? 'public' : 'blocked';
}

export async function jamfAddresses(
  base: string,
  origin: JamfOrigin = 'settings',
): Promise<LookupAddress[]> {
  const url = URL.parse(base);
  if (
    !url ||
    url.protocol !== 'https:' ||
    !/^https:\/\/[^/]/i.test(base) ||
    url.username ||
    url.password ||
    /[\\?#\s]/.test(base)
  )
    throw new BusinessRuleError(
      'Enter a valid Jamf Pro HTTPS address without credentials, a query or a fragment',
      'deviceSync.urlInvalid',
    );

  const host = url.hostname.replace(/^\[|\]$/g, '');
  const family = isIP(host);
  const addresses = family
    ? [{ address: host, family }]
    : await resolveHost(host);
  const scopes = addresses.map(addressScope);
  if (!addresses.length || scopes.includes('blocked'))
    throw new BusinessRuleError(
      'The Jamf Pro address resolves to a prohibited network',
      'deviceSync.urlInvalid',
    );
  if (origin !== 'config' && scopes.includes('private'))
    throw new BusinessRuleError(
      'Only public Jamf Pro addresses are allowed here. For a private server, ask your administrator to set deviceSync.jamf in config.yml.',
      'deviceSync.urlInvalid',
    );
  return addresses;
}

async function resolveHost(host: string): Promise<LookupAddress[]> {
  const signal = AbortSignal.timeout(10_000);
  try {
    return await Promise.race([
      lookup(host, { all: true }),
      new Promise<never>((_, reject) =>
        signal.addEventListener(
          'abort',
          () => reject(new Error('DNS lookup timed out')),
          {
            once: true,
          },
        ),
      ),
    ]);
  } catch {
    throw new BusinessRuleError(
      'Could not resolve the Jamf Pro address',
      'deviceSync.urlInvalid',
    );
  }
}

// Keep the original host for TLS and HTTP. Every socket in this pull uses
// the checked answers, even if DNS changes between sign-in and a later page.
export function jamfAgent(addresses: LookupAddress[]): Agent {
  return new Agent({
    connect: {
      lookup(_host, options, callback) {
        if (options.all) callback(null, addresses);
        else callback(null, addresses[0].address, addresses[0].family);
      },
    },
  });
}
