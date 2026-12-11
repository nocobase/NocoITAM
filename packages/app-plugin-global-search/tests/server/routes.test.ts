import { authenticationToken } from '@nocobase/app-plugin-authentication';
import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import {
  ApiError,
  findApiDocumentSchemaProblems,
  findUndeclaredApiRoutes,
  generateApiDocument,
} from '@nocobase/app-server/router';
import { ServiceContainer } from '@nocobase/service-provider';
import { Hono } from 'hono';
import { createMiddleware } from 'hono/factory';
import { beforeEach, describe, expect, it } from 'vitest';

import { GlobalSearchProvider } from '../../server/providers/global-search.js';
import { globalSearchRoutes } from '../../server/routes/global-search.js';
import { globalSearchToken } from '../../server/tokens.js';

/** Signed in as `x-user`; a request without it is answered 401. */
const authentication = {
  required: () =>
    createMiddleware(async (context, next) => {
      const user = context.req.header('x-user');
      if (!user)
        throw new ApiError({
          status: 'UNAUTHENTICATED',
          reason: 'NO_SESSION',
          domain: 'test',
          message: 'Sign in first.',
        });
      context.set('auth', { user: { id: user }, session: {} } as never);
      await next();
    }),
};

const people = [
  { id: 1, name: 'Ann Lee' },
  { id: 2, name: 'Bo Annis' },
  { id: 3, name: 'Cy Ward' },
];
const devices = [
  { id: 'd1', name: 'Ann’s laptop' },
  { id: 'd2', name: 'Spare monitor' },
];

describe('the global search route', () => {
  let router: Hono;
  let asked: { group: string; term: string; limit: number }[];

  beforeEach(async () => {
    asked = [];
    const container = new ServiceContainer();
    container.instance(authenticationToken, authentication as never);
    new GlobalSearchProvider({ container }).register();
    const registry = container.resolve(globalSearchToken);
    const searchIn =
      (key: string, rows: readonly { id: unknown; name: string }[]) =>
      async (_request: unknown, term: string, limit: number) => {
        asked.push({ group: key, term, limit });
        const found = rows.filter((row) =>
          row.name.toLowerCase().includes(term.toLowerCase()),
        );
        return { total: found.length, rows: found.slice(0, limit) };
      };
    registry.register({ key: 'people', search: searchIn('people', people) });
    registry.register({ key: 'devices', search: searchIn('devices', devices) });
    // Only `ann` may read the secrets; the search box sends its request.
    registry.register({
      key: 'secrets',
      search: async (reader, term, limit) =>
        reader.userId === 'ann' && reader.request?.req.header('x-user')
          ? searchIn('secrets', [{ id: 's1', name: 'Ann’s safe' }])(
              reader,
              term,
              limit,
            )
          : null,
    });
    router = new Hono();
    router.route(
      '/api',
      await globalSearchRoutes.createRouter({
        container,
      } as AppPluginApplication),
    );
  });

  const search = async (query: string, user?: string) => {
    const response = await router.request(
      `/api/globalSearch/records?${query}`,
      { headers: user ? { 'x-user': user } : {} },
    );
    return {
      status: response.status,
      body: (await response.json()) as {
        data: { key: string; total: number; rows: { id: unknown }[] }[];
      },
    };
  };

  it('refuses a caller who is not signed in', async () => {
    expect((await search('q=ann')).status).toBe(401);
  });

  it('answers every group in its order, leaving out the empty and the unreadable', async () => {
    const { status, body } = await search('q=ann', 'bo');
    expect(status).toBe(200);
    expect(body.data).toEqual([
      { key: 'people', total: 2, rows: [people[0], people[1]] },
      { key: 'devices', total: 1, rows: [devices[0]] },
    ]);
    expect((await search('q=ann', 'ann')).body.data.map((g) => g.key)).toEqual([
      'people',
      'devices',
      'secrets',
    ]);
  });

  it('asks only the named groups, with the limit given', async () => {
    const { body } = await search('q=ann&groups=people&limit=1', 'bo');
    expect(body.data).toEqual([{ key: 'people', total: 2, rows: [people[0]] }]);
    expect(asked).toEqual([{ group: 'people', term: 'ann', limit: 1 }]);
  });

  it('refuses an empty term and a limit out of range', async () => {
    expect((await search('q=%20', 'bo')).status).toBe(400);
    expect((await search('q=ann&limit=500', 'bo')).status).toBe(400);
  });

  it('declares itself in the API document', async () => {
    expect(findUndeclaredApiRoutes(router)).toEqual([]);
    const document = await generateApiDocument(router, {
      info: { title: 'Global search', version: '0.0.1' },
    });
    expect(findApiDocumentSchemaProblems(document)).toEqual([]);
  });
});
