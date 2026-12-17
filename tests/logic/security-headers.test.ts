// @vitest-environment node

import { Hono } from 'hono';
import { describe, expect, it } from 'vitest';

import { securityHeadersHttpMiddleware } from '../../server/security-headers.js';

/**
 * The header is the server's half of the Markdown exfiltration defence; the
 * renderer's half is `MarkdownImage` (tests/components/markdown-images.test.tsx).
 * It is asserted here so that half cannot go quietly.
 */
describe('security headers', () => {
  const respond = async (path = '/anything') => {
    const router = new Hono();
    securityHeadersHttpMiddleware.register(router, undefined as never);
    router.get('/restricted', (context) => {
      context.header('Content-Security-Policy', "default-src 'none'");
      return context.text('ok');
    });
    router.get('*', (context) => context.text('ok'));
    return router.request(path);
  };

  it('tells the browser to load images only from the application itself', async () => {
    const response = await respond();
    expect(response.headers.get('content-security-policy')).toBe(
      "img-src 'self' data: blob:",
    );
  });

  it('appends the image policy to an existing route policy', async () => {
    const response = await respond('/restricted');
    expect(response.headers.get('content-security-policy')).toBe(
      "default-src 'none', img-src 'self' data: blob:",
    );
  });

  it('applies to every path, the API included', async () => {
    for (const path of ['/', '/api/itam/devices', '/main/login']) {
      const response = await respond(path);
      expect(response.headers.get('content-security-policy')).toContain(
        "img-src 'self'",
      );
    }
  });
});
