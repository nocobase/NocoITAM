import type { LookupAddress } from 'node:dns';
import { Socket } from 'node:net';
import tls from 'node:tls';

import { fetch, Response, type RequestInit } from 'undici';
import { describe, expect, it, vi } from 'vitest';

import {
  configuredSources,
  createIntuneSource,
  createJamfSource,
  type DeviceSource,
} from '../../server/providers/itam/device-sources.js';

const lookup = vi.hoisted(() => vi.fn<() => Promise<LookupAddress[]>>());
vi.mock('node:dns/promises', () => ({ lookup }));

const jamf = {
  url: 'https://mdm.example',
  clientId: 'client',
  clientSecret: 'secret',
};
const intune = {
  tenantId: 'tenant',
  clientId: 'client',
  clientSecret: 'secret',
};
const collect = async (source: DeviceSource) => {
  const pages = [];
  for await (const page of source.pages()) pages.push(page);
  return pages;
};
const signIn = () => Response.json({ access_token: 'token' });

describe('Jamf destinations read during sync', () => {
  it.each([
    'http://mdm.example',
    'https://user:pass@mdm.example',
    'https://mdm.example?query',
    'https://mdm.example#hash',
    'https://127.1',
    'https://0x7f000001',
    'https://0.0.0.0',
    'https://10.1.2.3',
    'https://100.64.0.1',
    'https://169.254.169.254',
    'https://172.31.1.2',
    'https://192.168.1.1',
    'https://192.0.2.1',
    'https://224.1.2.3',
    'https://255.255.255.255',
    'https://[::]',
    'https://[::ffff:127.0.0.1]',
    'https://[fe80::1]',
    'https://[fc00::1]',
    'https://[2001:db8::1]',
    'https://[2002:7f00:1::]',
  ])(
    'blocks %s even for connections loaded from configuration',
    async (url) => {
      const send = vi.fn();
      const [source] = configuredSources(
        { jamf: { ...jamf, url } },
        { fetch: send },
      );
      await expect(collect(source)).rejects.toMatchObject({
        rule: 'deviceSync.urlInvalid',
      });
      expect(send).not.toHaveBeenCalled();
    },
  );

  it('pins all sockets to the checked DNS answers and checks again on the next pull', async () => {
    const addresses = [
      { address: '93.184.216.34', family: 4 },
      { address: '2606:4700:4700::1111', family: 6 },
    ];
    lookup
      .mockResolvedValueOnce(addresses)
      .mockResolvedValueOnce([{ address: '127.0.0.1', family: 4 }]);
    // Intercept the real dispatcher at the TLS boundary. No socket leaves the test.
    const connect = vi.spyOn(tls, 'connect').mockImplementation(() => {
      const socket = new tls.TLSSocket(new Socket());
      queueMicrotask(() => socket.destroy(new Error('simulated disconnect')));
      return socket;
    });
    try {
      const send = vi.fn(fetch).mockResolvedValueOnce(signIn());
      const source = createJamfSource(jamf, {
        fetch: send,
        attempts: 2,
        sleep: async () => undefined,
      });
      await expect(collect(source)).rejects.toMatchObject({
        code: 'UNAVAILABLE',
      });
      expect(connect).toHaveBeenCalledTimes(2);
      expect(
        send.mock.calls.every(
          ([, init]) => init?.dispatcher === send.mock.calls[0][1]?.dispatcher,
        ),
      ).toBe(true);
      for (const [options] of connect.mock.calls) {
        expect(options).toMatchObject({
          servername: 'mdm.example',
          host: 'mdm.example',
        });
        const resolve = (options as tls.ConnectionOptions).lookup!;
        const all = vi.fn();
        resolve('mdm.example', { all: true }, all);
        expect(all).toHaveBeenCalledWith(null, addresses);
        const one = vi.fn();
        resolve('mdm.example', {}, one);
        expect(one).toHaveBeenCalledWith(null, addresses[0].address, 4);
      }
      expect(lookup).toHaveBeenCalledTimes(1);
      await expect(collect(source)).rejects.toMatchObject({
        rule: 'deviceSync.urlInvalid',
      });
      expect(send).toHaveBeenCalledTimes(3);
    } finally {
      connect.mockRestore();
    }
  });
});

describe('device management HTTP requests', () => {
  it.each(['jamf', 'intune'] as const)(
    'refuses redirects during %s sign-in and inventory reads',
    async (key) => {
      for (const signedIn of [false, true]) {
        const send = vi.fn<typeof fetch>();
        if (signedIn) send.mockResolvedValueOnce(signIn());
        send.mockResolvedValueOnce(
          new Response(null, {
            status: 307,
            headers: { location: 'http://127.0.0.1/' },
          }),
        );
        const [source] = configuredSources(
          {
            [key]:
              key === 'jamf'
                ? { ...jamf, url: 'https://93.184.216.34' }
                : intune,
          },
          { fetch: send },
        );
        await expect(collect(source)).rejects.toMatchObject({
          code: 'INVALID_RESPONSE',
        });
        expect(send).toHaveBeenCalledTimes(signedIn ? 2 : 1);
        for (const [, init] of send.mock.calls) {
          expect(init?.redirect).toBe('manual');
          expect(init?.signal).toBeInstanceOf(AbortSignal);
        }
      }
    },
  );

  it('aborts a stalled request and retries with a fresh deadline', async () => {
    const timeout = AbortSignal.timeout.bind(AbortSignal);
    const clock = vi
      .spyOn(AbortSignal, 'timeout')
      .mockImplementation(() => timeout(5));
    const signals: AbortSignal[] = [];
    try {
      const source = createIntuneSource(intune, {
        attempts: 2,
        sleep: async () => undefined,
        fetch: async (_url, init?: RequestInit) => {
          const signal = init!.signal!;
          signals.push(signal);
          return new Promise<never>((_, reject) =>
            signal.addEventListener('abort', () => reject(signal.reason), {
              once: true,
            }),
          );
        },
      });
      await expect(collect(source)).rejects.toMatchObject({
        code: 'UNAVAILABLE',
      });
      expect(signals).toHaveLength(2);
      expect(signals[0]).not.toBe(signals[1]);
      expect(signals.every((signal) => signal.aborted)).toBe(true);
    } finally {
      clock.mockRestore();
    }
  });

  it.each([
    'https://graph.microsoft.com.example/page',
    'https://graph.microsoft.com@other.example/',
    'https://graph.microsoft.com:8443/page',
    'http://graph.microsoft.com/page',
    '/page',
    'blob:https://graph.microsoft.com/id',
  ])('stops before sending the bearer token to %s', async (link) => {
    const send = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(signIn())
      .mockResolvedValueOnce(
        Response.json({ value: [], '@odata.nextLink': link }),
      );
    await expect(
      collect(createIntuneSource(intune, { fetch: send })),
    ).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
    expect(send).toHaveBeenCalledTimes(2);
  });
});
