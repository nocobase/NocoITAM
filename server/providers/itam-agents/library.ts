import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { Agents } from '@nocobase/app-plugin-agents/server/tokens';
import type { DatabaseManager } from '@nocobase/db';

import manifest from '../../../package.json' with { type: 'json' };
import { readMarker } from './markers.js';

/**
 * The library ids ITAM recorded while it put its skills there itself, until
 * the Agents plugin did (2026-12-24). Only read, to hand those skills over.
 */
const SKILLS_MARKER = 'agents-skills-v1';

/**
 * ai/skills beside the server: the repository's in development, the copy
 * the build puts in `dist/ai/skills` in a deployment.
 */
export const SKILLS_DIR = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  '..',
  'ai',
  'skills',
);

/** Skills ITAM once shipped and no longer does. */
const RETIRED_SKILLS: readonly string[] = [
  // Replaced by renewal rules (2026-10-29).
  'renewal-review',
  // Renamed product-lookup and delivery-matching (2026-10-30).
  'catalog',
  'receiving',
];

/**
 * ITAM's method skills (ai/skills, named in skill.ts) as skills of the
 * library, where people read and edit them under AI → 技能. The Agents plugin
 * adds the new ones, brings the ones nobody changed to this release's
 * SKILL.md, and leaves what an administrator changed or deleted, offering a
 * changed one the newer version. The background work reads the library's
 * current version (`readSkill` in ai-model.ts).
 */
export async function provisionSkills(
  agents: Agents,
  database: DatabaseManager,
): Promise<void> {
  await agents.skills.declareShipped({
    // The id is the plugin's key to these skills: never change it.
    app: { id: 'nocoitam', name: 'NocoITAM' },
    version: manifest.version,
    directory: SKILLS_DIR,
    previousIds: skillIdsOf(await readMarker(database, SKILLS_MARKER)),
    retired: RETIRED_SKILLS,
  });
}

function skillIdsOf(
  marker: Record<string, unknown> | null,
): Record<string, string> {
  const ids = marker?.skillIds;
  return ids && typeof ids === 'object'
    ? Object.fromEntries(
        Object.entries(ids).filter(
          (entry): entry is [string, string] =>
            typeof entry[1] === 'string' && entry[1] !== '',
        ),
      )
    : {};
}
