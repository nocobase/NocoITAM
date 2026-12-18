import type { MiddlewareHandler } from 'hono';

export const requireTestUser: MiddlewareHandler = async (context, next) => {
  const user = context.req.header('x-test-user');
  if (!user) {
    return context.json({ code: 'UNAUTHENTICATED' }, 401);
  }
  // The session the real plugin sets, for routes that read the user from it.
  context.set('auth', { user: { id: user }, session: {} } as never);
  await next();
};
