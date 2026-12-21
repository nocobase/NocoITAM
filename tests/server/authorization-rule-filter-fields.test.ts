import { expect } from 'vitest';
import { createAppTest } from '@nocobase/app-testing/server';
import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { createStandaloneServer } from '../../server/standalone.js';

const test = createAppTest({
  createServer: createStandaloneServer,
  connections: ['main'],
  config: {
    app: { publicOrigin: 'http://localhost' },
    auth: { secret: 'test-auth-secret-at-least-32-characters' },
  },
});

interface DataScope {
  readonly key: string;
  readonly collection: string;
  readonly fields: readonly string[];
  readonly recordAccess: readonly string[];
}

interface Resource {
  readonly id: string;
  readonly dataScopes?: Record<string, readonly DataScope[]>;
}

interface Options {
  readonly sections: readonly {
    readonly subsections: readonly {
      readonly resources: readonly Resource[];
    }[];
  }[];
}

const resourceOf = (options: Options, id: string) =>
  options.sections
    .flatMap((section) => section.subsections)
    .flatMap((subsection) => subsection.resources)
    .find((resource) => resource.id === id);

// ITAM registers its Collections connection-qualified (`main.devices`). The
// rule pages' Custom Filter offers the fields their catalogue lists for that
// name; an empty list left the filter with nothing to choose (2026-12-19).
test('sharing and restriction rules list the fields a Custom Filter on devices can use', async ({
  testApp,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  for (const path of [
    '/authorization/sharingRules/options',
    '/authorization/restrictionRules/options',
  ]) {
    const response = await admin.fetch(path);
    expect(response.status).toBe(200);
    const options = ((await response.json()) as { data: Options }).data;

    const devices = resourceOf(options, 'itam.devices');
    const scopes = Object.values(devices?.dataScopes ?? {}).flat();
    expect(scopes.length).toBeGreaterThan(0);
    for (const scope of scopes) {
      expect(scope.collection).toBe('main.devices');
      expect(scope.fields).toEqual(
        expect.arrayContaining(['deviceNo', 'status']),
      );
      expect(scope.recordAccess).toContain('customFilter');
    }
  }
});
