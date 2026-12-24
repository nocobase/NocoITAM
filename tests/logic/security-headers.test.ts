// @vitest-environment node

import type { Application } from '@nocobase/app-server/application';
import { AppConfig } from '@nocobase/app-server/config';
import { Hono } from 'hono';
import { describe, expect, it } from 'vitest';

import { securityHeadersHttpMiddleware } from '../../server/security-headers.js';

/**
 * The header is the server's half of the Markdown exfiltration defence; the
 * renderer's half is `MarkdownImage` (tests/components/markdown-images.test.tsx).
 * It is asserted here so that half cannot go quietly.
 */
describe('security headers', () => {
  const respond = async (path = '/anything', frameAncestors?: string[]) => {
    const router = new Hono();
    const config = new AppConfig().load({
      name: 'security-test',
      read: async () => ({
        kind: 'map',
        value: frameAncestors ? { security: { frameAncestors } } : {},
      }),
    });
    await config.loadAll();
    await securityHeadersHttpMiddleware.register(router, {
      config,
    } as Application);
    router.get('/images', (context) => {
      context.header('Content-Security-Policy', "default-src 'none'");
      return context.text('ok');
    });
    router.get('/framed', (context) => {
      context.header(
        'Content-Security-Policy',
        "default-src 'self'; Frame-Ancestors https://partner.example",
      );
      return context.text('ok');
    });
    router.get('/restricted', (context) => {
      context.header('Content-Security-Policy', "default-src 'none'");
      context.header('Referrer-Policy', 'no-referrer');
      context.header('X-Frame-Options', 'DENY');
      return context.text('ok');
    });
    router.get('*', (context) => context.text('ok'));
    return router.request(path);
  };

  it('tells the browser to load images only from the application itself', async () => {
    const response = await respond();
    expect(response.headers.get('content-security-policy')).toBe(
      "img-src 'self' data: blob:; object-src 'none'; base-uri 'self'",
    );
  });

  it('appends the image policy to an existing route policy', async () => {
    const response = await respond('/restricted', ['self']);
    expect(response.headers.get('referrer-policy')).toBe('no-referrer');
    expect(response.headers.get('x-frame-options')).toBe('DENY');
    expect(response.headers.get('content-security-policy')).toBe(
      "default-src 'none', img-src 'self' data: blob:; object-src 'none'; base-uri 'self'",
    );
  });

  it('keeps cross-origin framing open for an empty list', async () => {
    const { headers } = await respond('/', []);
    expect(headers.has('x-frame-options')).toBe(false);
    expect(headers.get('content-security-policy')).toBe(
      "img-src 'self' data: blob:; object-src 'none'; base-uri 'self'",
    );
  });

  it('appends the configured origins alongside unrelated route policies', async () => {
    const { headers } = await respond('/images', [
      'self',
      'https://www.example.com:8443',
    ]);
    expect(headers.has('x-frame-options')).toBe(false);
    expect(headers.get('content-security-policy')).toBe(
      "default-src 'none', frame-ancestors 'self' https://www.example.com:8443, img-src 'self' data: blob:; object-src 'none'; base-uri 'self'",
    );
  });

  it('leaves a route’s frame-ancestors in control', async () => {
    const { headers } = await respond('/framed', ['self']);
    expect(headers.get('content-security-policy')).toBe(
      "default-src 'self'; Frame-Ancestors https://partner.example, img-src 'self' data: blob:; object-src 'none'; base-uri 'self'",
    );
  });

  it('applies to every path, the API included', async () => {
    for (const path of ['/', '/api/itam/devices', '/main/login']) {
      const response = await respond(path);
      expect(response.headers.get('x-content-type-options')).toBe('nosniff');
      expect(response.headers.get('referrer-policy')).toBe(
        'strict-origin-when-cross-origin',
      );
      expect(response.headers.has('x-frame-options')).toBe(false);
      expect(response.headers.get('content-security-policy')).not.toContain(
        'frame-ancestors',
      );
      expect(response.headers.get('content-security-policy')).toContain(
        "img-src 'self'",
      );
    }
  });
});
