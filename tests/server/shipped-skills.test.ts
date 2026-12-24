import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { agentsToken } from '@nocobase/app-plugin-agents/server/tokens';
import { DEFAULT_ADMIN_CREDENTIALS } from '@nocobase/app-plugin-authentication/testing';
import { createAppTest } from '@nocobase/app-testing/server';
import { databaseManagerToken } from '@nocobase/db';
import { expect } from 'vitest';

import { provisionSkills } from '../../server/providers/itam-agents/library.js';
import {
  METHOD_SKILLS,
  READING_SKILLS,
  WORK_SKILLS,
} from '../../server/providers/itam-agents/skill.js';
import { createStandaloneServer } from '../../server/standalone.js';

// ITAM's skills in the Agents plugin's library (library.ts), in the real
// application: a new installation, and one whose skills ITAM put there
// itself before the plugin did (2026-12-24).
const test = createAppTest({
  createServer: createStandaloneServer,
  connections: ['main'],
  config: {
    ...(!process.env.NOCOBASE_TEST_DB_DIALECT ||
    process.env.NOCOBASE_TEST_DB_DIALECT === 'sqlite'
      ? { database: { connections: { main: { filename: ':memory:' } } } }
      : {}),
    auth: { secret: 'test-auth-secret-at-least-32-characters' },
    users: { initialAdmin: DEFAULT_ADMIN_CREDENTIALS },
  },
});

const shipped = (name: string) =>
  readFile(path.resolve('ai/skills', name, 'SKILL.md'), 'utf8');
const body = (text: string) =>
  text.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/u, '').trim();
const skill = (name: string, text: string) =>
  `---\nname: ${name}\ndescription: A method.\n---\n\n${text}\n`;

test('a new installation has every skill, as shipped', async ({ testApp }) => {
  const agents = testApp.application.container.resolve(agentsToken);
  const list = await agents.skills.list();
  expect(list.map((item) => item.slug).sort()).toEqual(
    [...METHOD_SKILLS, ...WORK_SKILLS, ...READING_SKILLS].sort(),
  );
  for (const item of list) {
    expect(item).toMatchObject({
      version: 1,
      shipped: { app: { id: 'nocoitam' }, modified: false, update: null },
    });
    expect(body((await agents.skills.get(item.id)).content)).toBe(
      body(await shipped(item.slug)),
    );
  }
});

test('takes over the skills ITAM put there itself', async ({ testApp }) => {
  const { container } = testApp.application;
  const agents = container.resolve(agentsToken);
  const database = container.resolve(databaseManagerToken);
  const { query } = database.connection();
  // As before the plugin kept track: no records of its own, ITAM's ids.
  for (const item of await agents.skills.list())
    await agents.skills.remove(item.id);
  await query.deleteFrom('agShippedSkills').allowAllRows().execute();
  const user = await query
    .selectFrom('user')
    .select('id')
    .executeTakeFirstOrThrow<{ id: string }>();
  const add = async (name: string, text = 'As shipped before') =>
    (await agents.skills.create(null, { content: skill(name, text) })).id;
  const ids = {
    onboarding: await add('onboarding'),
    offboarding: await add('offboarding'),
    'device-sync': await add('device-sync'),
    catalog: await add('catalog'),
    receiving: await add('receiving'),
  };
  const edit = (id: string, name: string) =>
    agents.skills.save(id, String(user.id), {
      content: skill(name, 'Our own way'),
      files: [],
      expectedRevision: 1,
    });
  await edit(ids.offboarding, 'offboarding');
  await edit(ids.receiving, 'receiving');
  await agents.skills.remove(ids['device-sync']);
  await query
    .insertInto('itamSettings')
    .values({
      key: 'agents-skills-v1',
      value: { skillIds: ids },
      updatedById: null,
      updatedAt: new Date(),
    })
    .execute();

  await provisionSkills(agents, database);

  // Nobody changed it: this release's, under the same id.
  const untouched = await agents.skills.get(ids.onboarding);
  expect(untouched).toMatchObject({ version: 2, shipped: { modified: false } });
  expect(body(untouched.content)).toBe(body(await shipped('onboarding')));
  // An administrator's: kept, with the newer version offered.
  const edited = await agents.skills.get(ids.offboarding);
  expect(edited.version).toBe(2);
  expect(body(edited.content)).toBe('Our own way');
  expect(edited.shipped?.modified).toBe(true);
  expect(edited.shipped?.update).not.toBeNull();
  // Deleted stays deleted; one ITAM no longer ships goes unless changed.
  const slugs = (await agents.skills.list()).map((item) => item.slug);
  expect(slugs).not.toContain('device-sync');
  expect(slugs).not.toContain('catalog');
  expect(slugs).toContain('receiving');
  // One never there before is added.
  expect(slugs).toContain('form-capture');

  // The next start changes nothing.
  const before = await agents.skills.list();
  await provisionSkills(agents, database);
  expect(await agents.skills.list()).toEqual(before);
});
