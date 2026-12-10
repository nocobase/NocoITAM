import { describe, expect, it } from 'vitest';

import plugin from '../../server/index.js';

describe('@nocobase/app-plugin-import-export', () => {
  it('declares its provider and routes', () => {
    expect(plugin).toMatchObject({
      packageName: '@nocobase/app-plugin-import-export',
      serviceProviders: expect.any(Array),
      routes: expect.any(Array),
    });
  });
});
