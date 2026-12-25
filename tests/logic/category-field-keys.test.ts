// @vitest-environment node
import { databaseManagerToken } from '@nocobase/db';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { masterDataRoutes } from '../../server/routes/itam/master-data.js';
import { createTestApp, type TestApp } from '../support/test-app.js';

const manager = { user: 'mia', role: 'manager' as const };
const colour = { key: 'color', label: 'Colour', type: 'text' };
const speed = { key: 'speed', label: 'Speed', type: 'number' };
let app: TestApp;

const send = async (method: string, path: string, body: unknown) => {
  const response = await app.request(`/api/itam/master/${path}`, {
    method,
    body: JSON.stringify(body),
    headers: { 'content-type': 'application/json' },
    ...manager,
  });
  return {
    status: response.status,
    body: (await response.json()) as Record<string, unknown>,
  };
};
const created = async (path: string, body: unknown) => {
  const answer = await send('POST', path, body);
  if (answer.status !== 201) throw new Error(JSON.stringify(answer));
  return (answer.body.data as { id: string }).id;
};

beforeEach(async () => {
  app = await createTestApp({ seeds: true });
  await app.mount(masterDataRoutes);
});
afterEach(async () => {
  await app.destroy();
});

/** Records' values are filed under a field's key, so it stays while any do. */
describe('the keys of a category’s extended fields', () => {
  it('keeps a key a model holds a value under, whatever else changes', async () => {
    const categoryId = await created('categories', {
      name: 'Printer',
      appliesTo: 'device',
      fieldTemplate: [colour, speed],
    });
    await created('models', {
      name: 'P1',
      categoryId,
      manufacturerId: 'mfr-apple',
      attributes: { color: 'Black', speed: '' },
    });
    const save = (fieldTemplate: unknown) =>
      send('PATCH', `categories/${categoryId}`, { fieldTemplate });

    for (const template of [
      [{ ...colour, key: 'shade' }, speed],
      [speed],
      [],
      null,
    ]) {
      const refused = await save(template);
      expect(refused.status).toBe(422);
      expect(refused.body.message).toBe(
        'Records hold values in the field Colour; hide it instead of deleting it or changing its key',
      );
    }
    // Renamed or hidden, the values are still found; a key nobody uses goes.
    expect(
      (await save([{ ...colour, label: 'Shade', hidden: true }])).status,
    ).toBe(200);
  });

  it.each(['stockItems', 'entitlements'])(
    'counts the values %s hold',
    async (collection) => {
      const db = app.container.resolve(databaseManagerToken);
      const stock = collection === 'stockItems';
      const categoryId = await created('categories', {
        name: 'Extra',
        appliesTo: stock ? 'accessory' : 'entitlement',
        fieldTemplate: [colour],
      });
      const now = '2026-03-01T09:00:00.000';
      await db
        .query()
        .insertInto(collection)
        .values({
          id: 'held',
          name: 'Held',
          categoryId,
          attributes: JSON.stringify({ color: 'Black' }),
          ownerId: 'mia',
          createdById: 'mia',
          createdAt: now,
          updatedAt: now,
          ...(stock
            ? { kind: 'accessory', locationId: 'loc-hq' }
            : {
                kind: 'perpetual',
                licensingModel: 'perUser',
                complianceStatus: 'compliant',
                softwareProductId: 'sp-adobe-creative-cloud',
              }),
        })
        .execute();
      const refused = await send('PATCH', `categories/${categoryId}`, {
        fieldTemplate: [],
      });
      expect(refused.status).toBe(422);
      const stats = await app.request(
        `/api/itam/master/categories/${categoryId}/stats`,
        manager,
      );
      expect(await stats.json()).toMatchObject({
        data: { attributeUsage: { color: 1 } },
      });
    },
  );
});
