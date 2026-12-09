// @vitest-environment node
import { expect, it } from 'vitest';

import { EN_US } from '../../server/providers/itam/demo-content/en-US.js';
import { ZH_CN } from '../../server/providers/itam/demo-content/zh-CN.js';

// The demo story is told once per language (`demo-content/`, 2026-12-09):
// both files hold the same keys and the same number of everything, since
// the story picks its words by key and index.
it('tells the same story in both languages', () => {
  const keys = (value: object) => Object.keys(value).sort();
  expect(keys(ZH_CN.texts)).toEqual(keys(EN_US.texts));
  expect(keys(ZH_CN.vendors)).toEqual(keys(EN_US.vendors));
  expect(keys(ZH_CN.moreVendors)).toEqual(keys(EN_US.moreVendors));
  expect(keys(ZH_CN.modelSpecs)).toEqual(keys(EN_US.modelSpecs));
  expect(ZH_CN.people).toHaveLength(EN_US.people.length);
  expect(ZH_CN.joiners).toHaveLength(EN_US.joiners.length);
  expect(ZH_CN.crew).toHaveLength(EN_US.crew.length);
  expect(ZH_CN.staff.map((spec) => spec.key)).toEqual(
    EN_US.staff.map((spec) => spec.key),
  );
  // Only the leaver signs in among the people, at the same place in both.
  const signsIn = (people: typeof EN_US.people) =>
    people.flatMap((person, index) => (person.username ? [index] : []));
  expect(signsIn(ZH_CN.people)).toEqual(signsIn(EN_US.people));
});
