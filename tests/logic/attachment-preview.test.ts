// @vitest-environment node
import { afterEach, expect, it } from 'vitest';
import {
  ServerFileRepositoryManager,
  serverFileRepositoryManagerToken,
} from '@nocobase/app-plugin-file/server';

import {
  attachmentFileRoutes,
  attachmentLinkRoutes,
} from '../../server/routes/itam/attachments.js';
import { createTestApp, json, type TestApp } from '../support/test-app.js';

async function vendor(app: TestApp, id: string) {
  await app.db.database
    .query()
    .insertInto('vendors')
    .values({
      id,
      name: id,
      types: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    })
    .execute();
}
let app: TestApp | undefined;
afterEach(async () => {
  await app?.destroy();
});

it.each(['/main', ''])(
  'returns a usable content URL for an existing Markdown attachment at base path %s',
  async (publicBasePath) => {
    app = await createTestApp();
    Object.assign(app.app, { publicBasePath });
    // URL generation uses repository metadata only; no storage reads are expected.
    const drive = {} as ConstructorParameters<
      typeof ServerFileRepositoryManager
    >[1];
    app.container.instance(
      serverFileRepositoryManagerToken,
      new ServerFileRepositoryManager(app.db.database, drive),
    );
    const id = '00000000-0000-4000-8000-000000000001';
    const query = app.db.database.query();
    await vendor(app, 'ticket');
    await query
      .insertInto('itamFiles')
      .values({
        id,
        disk: 'local',
        key: 'objects/spec.md',
        filename: 'CRM-SPEC.md',
        ext: 'md',
        mimeType: 'text/markdown',
        size: 10,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .execute();
    await query
      .insertInto('attachmentLinks')
      .values({
        id: 'link',
        fileId: id,
        ownerType: 'vendors',
        ownerId: 'ticket',
        uploadedById: 'mia',
        createdAt: new Date(),
      })
      .execute();
    for (const contribution of attachmentFileRoutes)
      await app.mount(
        contribution,
        contribution.scope === 'api' ? '/api' : '/',
      );
    await app.mount(attachmentLinkRoutes);
    expect(
      (await app.request('/api/itam/attachments/vendors/ticket')).status,
    ).toBe(401);
    expect(
      (
        await app.request('/api/itam/attachments/purchaseOrders/order', {
          user: 'li',
          role: 'employee',
        })
      ).status,
    ).toBe(403);
    const path = '/api/itam/attachments/vendors/ticket';
    for (const action of ['findOne', 'findMany']) {
      const lookup = (filename: string) =>
        app!.request('/api/itamAttachments/' + action, {
          ...json({ filter: { filename } }),
          role: 'scoped',
          user: 'elsewhere',
        });
      const match = await lookup('CRM-SPEC.md');
      const miss = await lookup('absent.md');
      expect(match.status).toBe(403);
      expect(miss.status).toBe(match.status);
      expect(await miss.text()).toEqual(await match.text());
    }
    for (const role of ['scoped', 'hiddenFile', 'employee'] as const) {
      const who = { role, user: 'elsewhere' };
      for (const denied of [
        await app.request('/uploads/itam/' + id + '.md', who),
        await app.request('/api/itamAttachments/findOne', {
          ...who,
          ...json({ filter: { id } }),
        }),
        await app.request(path, who),
        await app.request(path, { ...who, ...json({ fileIds: [id] }) }),
        await app.request(path + '/document-text', {
          ...who,
          ...json({ fileId: id }),
        }),
        await app.request('/api/itam/attachments/links/link', {
          ...who,
          method: 'DELETE',
        }),
      ]) {
        expect(denied.status).toBe(403);
        expect(await denied.text()).not.toContain('CRM-SPEC');
      }
    }
    expect(
      (await app.request(path, { role: 'scoped', user: 'ticket' })).status,
    ).toBe(200);
    await vendor(app, 'other');
    expect(
      (
        await app.request('/api/itam/attachments/vendors/other', {
          role: 'manager',
          user: 'mia',
          ...json({ fileIds: [id] }),
        })
      ).status,
    ).toBe(400);
    const response = await app.request('/api/itam/attachments/vendors/ticket', {
      user: 'mia',
      role: 'manager',
    });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.data[0].files[0]).toMatchObject({
      filename: 'CRM-SPEC.md',
      contentUrl: `${publicBasePath}/uploads/itam/${id}.md`,
    });
  },
);

it('writes attaching and removing a file to the timeline as events', async () => {
  app = await createTestApp();
  const id = '00000000-0000-4000-8000-000000000002';
  const query = app.db.database.query();
  await vendor(app, 'dev-1');
  await query
    .insertInto('itamFiles')
    .values({
      id,
      disk: 'local',
      pendingUploaderId: 'mia',
      key: 'objects/quote.pdf',
      filename: 'quote.pdf',
      ext: 'pdf',
      mimeType: 'application/pdf',
      size: 10,
      createdAt: new Date().toISOString().slice(0, -1),
      updatedAt: new Date(),
    })
    .execute();
  await app.mount(attachmentLinkRoutes);
  const linked = await app.request('/api/itam/attachments/vendors/dev-1', {
    ...json({ fileIds: [id] }),
    user: 'mia',
    role: 'manager',
  });
  expect(linked.status).toBe(201);
  const linkId = (await linked.json()).data[0].linkId;
  expect(
    (
      await app.request(`/api/itam/attachments/links/${linkId}`, {
        method: 'DELETE',
        user: 'mia',
        role: 'manager',
      })
    ).status,
  ).toBe(200);

  // Removal does not turn the file back into a pending upload.
  expect(
    (
      await app.request('/api/itam/attachments/vendors/dev-1', {
        ...json({ fileIds: [id] }),
        user: 'mia',
        role: 'manager',
      })
    ).status,
  ).toBe(400);

  // Attaching a file is something someone did, so it reads as an event; the
  // change log keeps field changes only.
  const changes = await query
    .selectFrom('changeLogs')
    .select(['action', 'field'])
    .where('subjectType', '=', 'vendors')
    .where('subjectId', '=', 'dev-1')
    .execute();
  expect(changes).toEqual([]);
  const events = await query
    .selectFrom('historyEvents')
    .select(['type', 'summary'])
    .where('subjectType', '=', 'vendors')
    .where('subjectId', '=', 'dev-1')
    .orderBy('createdAt', 'asc')
    .execute();
  expect(events).toEqual([
    { type: 'attachmentAdded', summary: 'Attached quote.pdf' },
    { type: 'attachmentRemoved', summary: 'Removed quote.pdf' },
  ]);
});

it("detaches a file only under update on the record's Collection", async () => {
  app = await createTestApp();
  const query = app.db.database.query();
  await vendor(app, 'po-1');
  await query
    .insertInto('itamFiles')
    .values({
      id: '00000000-0000-4000-8000-000000000003',

      disk: 'local',
      key: 'objects/invoice.pdf',
      filename: 'invoice.pdf',
      ext: 'pdf',
      mimeType: 'application/pdf',
      size: 10,
      createdAt: new Date().toISOString().slice(0, -1),
      updatedAt: new Date(),
    })
    .execute();
  await query
    .insertInto('attachmentLinks')
    .values({
      id: 'link-1',
      fileId: '00000000-0000-4000-8000-000000000003',
      ownerType: 'vendors',
      ownerId: 'po-1',
      uploadedById: 'mia',
      createdAt: new Date(),
    })
    .execute();
  await app.mount(attachmentLinkRoutes);
  const detach = (init: { user?: string; role?: 'employee' | 'manager' }) =>
    app!.request('/api/itam/attachments/links/link-1', {
      method: 'DELETE',
      ...init,
    });
  const remaining = async () =>
    (
      await query
        .selectFrom('attachmentLinks')
        .select('id')
        .where('id', '=', 'link-1')
        .execute()
    ).length;

  expect((await detach({})).status).toBe(401);
  const refused = await detach({ user: 'li', role: 'employee' });
  expect(refused.status).toBe(403);
  expect(await refused.json()).toMatchObject({ code: 'FORBIDDEN' });
  expect(await remaining()).toBe(1);

  expect(
    (
      await app.request('/api/itam/attachments/links/missing', {
        method: 'DELETE',
        user: 'mia',
        role: 'manager',
      })
    ).status,
  ).toBe(404);
  const done = await detach({ user: 'mia', role: 'manager' });
  expect(done.status).toBe(200);
  expect(await done.json()).toEqual({ data: { deleted: 1 } });
  expect(await remaining()).toBe(0);
});
