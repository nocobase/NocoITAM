import { expect, it } from 'vitest';
import { resolveAppRuntime } from '@nocobase/app-client/runtime';
import type { AppClientRegisteredRoute } from '@nocobase/app-client/plugins';
import appRuntime from '../../client/runtime.js';
import { baseline } from '../../server/test-data/perf/baseline.js';
import { parameters } from '../../server/test-data/perf/parameters.js';

it('binds dynamic pages by registered route ID and explains unavailable parameters', async () => {
  const { routes } = await resolveAppRuntime(appRuntime);
  const { params, missing, routeBindings } = parameters(
    baseline('admin'),
    {
      userId: 'admin',
      assignmentId: 'assignment',
      skillId: 'skill',
      version: '1',
    },
    {},
  );
  const unbound: string[] = [];
  const visit = (route: AppClientRegisteredRoute) => {
    for (const [, name] of (route.path ?? '').matchAll(/:(\w+)/g)) {
      if (
        name === 'id'
          ? !routeBindings[route.id]?.id && !missing[route.id]
          : !Object.hasOwn(params, name) && !missing[name]
      )
        unbound.push(route.id + ' ' + name);
    }
    route.children?.forEach(visit);
  };
  routes.forEach(visit);
  expect(unbound).toEqual([]);
});
