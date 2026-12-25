// @vitest-environment node
import { expect, it } from 'vitest';

import {
  listAll,
  type DomainAccess,
} from '../../server/providers/itam/domains.js';

const rows = Array.from({ length: 450 }, (_, index) => ({ id: `r${index}` }));
const domains = {
  list: (_collection, { page = 1, pageSize = 20 }) => {
    // As the services do: a page holds 200 at most.
    const size = Math.min(pageSize, 200);
    return Promise.resolve({
      data: rows.slice((page - 1) * size, page * size),
      total: rows.length,
      page,
      pageSize: size,
    });
  },
} as Pick<DomainAccess, 'list'> as DomainAccess;
const read = (limit?: number) =>
  listAll(domains, 'categories', { sort: 'sort' }, {} as never, limit);

it('reads a list past the 200 a page holds', async () => {
  expect((await read()).map((row) => row.id)).toEqual(
    rows.map((row) => row.id),
  );
});

it('stops at the limit a prompt sets', async () => {
  expect(await read(250)).toEqual(rows.slice(0, 250));
});
