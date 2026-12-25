import { defineHttpMiddleware } from '@nocobase/app-server/router';
import type { Application } from '@nocobase/app-server/application';

import type { SecurityConfig } from './config/security.js';

/**
 * The second line against exfiltration through the assistant's Markdown.
 *
 * The model's answers are rendered as Markdown, and the register's own fields
 * reach the conversation, so an instruction planted in a device's notes or an
 * imported row can ask for an image whose URL carries what the model just
 * read. The renderer loads only images on this site
 * (`MarkdownImage` in `client/components/markdown-view.tsx`), and this header
 * holds the same line in the browser should a renderer ever miss it.
 *
 * In the image policy, 'self' covers uploads, and data: and blob: cover
 * charts a report builds for itself. Framing is configured independently.
 */
export const securityHeadersHttpMiddleware = defineHttpMiddleware<Application>({
  name: 'security-headers',
  register(router, app) {
    const ancestors =
      app.config.get<SecurityConfig>('security')?.frameAncestors;
    const sources = ancestors
      ?.map((source) =>
        source === 'self' || source === "'self'"
          ? "'self'"
          : new URL(source).origin,
      )
      .join(' ');

    router.use('*', async (context, next) => {
      await next();
      context.header('X-Content-Type-Options', 'nosniff');
      if (!context.res.headers.has('Referrer-Policy'))
        context.header('Referrer-Policy', 'strict-origin-when-cross-origin');
      // A second framing policy would intersect the route's own allowlist.
      // A CSP frame-ancestors directive would also override a route's X-Frame-Options.
      if (
        sources &&
        !context.res.headers.has('X-Frame-Options') &&
        !/(?:^|[;,])\s*frame-ancestors(?:\s|[;,]|$)/i.test(
          context.res.headers.get('Content-Security-Policy') ?? '',
        )
      )
        context.header(
          'Content-Security-Policy',
          `frame-ancestors ${sources}`,
          { append: true },
        );
      context.header(
        'Content-Security-Policy',
        "img-src 'self' data: blob:; object-src 'none'; base-uri 'self'",
        // Added to whatever a response set for itself rather than replacing it.
        { append: true },
      );
    });
  },
});
