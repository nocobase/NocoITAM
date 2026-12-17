import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire, findPackageJSON } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { create } from 'tar';
import { expect, it } from 'vitest';

// Exercise the installed readers patched for tar 8, including the CLI's
// transitive backup package. Neither test needs an application or a session.
const resolve = createRequire(import.meta.url).resolve;

function reader(manifest: string, file: string) {
  return import(pathToFileURL(join(dirname(manifest), 'dist', file)).href);
}

it('reads back a backup and checks its digest and file inventory', async () => {
  const manifest = findPackageJSON(
    '@nocobase/backup',
    resolve('@nocobase/app-cli/package.json'),
  );
  if (!manifest) throw new Error('Missing CLI backup package');
  const { createBackup, inspectBackup } = await reader(manifest, 'index.js');
  const dir = await mkdtemp(join(tmpdir(), 'itam-backup-'));
  try {
    const root = join(dir, 'documents');
    await mkdir(root);
    await writeFile(join(root, 'order.txt'), 'order');
    const output = join(dir, 'backup.tar.gz');
    const { sha256 } = await createBackup(
      {
        appName: 'itam',
        appVersion: 'test',
        connections: [],
        disks: [{ name: 'documents', driver: 'fs', root }],
        keyFingerprints: [],
        withStoppedApp: (run: () => Promise<unknown>) => run(),
      },
      { output, online: false },
    );
    await expect(inspectBackup(output, { sha256 })).resolves.toMatchObject({
      disks: [{ name: 'documents', count: 1, size: 5 }],
    });
    await expect(
      inspectBackup(output, { sha256: '0'.repeat(64) }),
    ).rejects.toMatchObject({
      code: 'BACKUP_DIGEST_MISMATCH',
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

it('skips non-log entries and merges compressed log files in time order', async () => {
  const { logsTimeline } = await reader(
    resolve('@nocobase/app-cli-client/package.json'),
    'logs.js',
  );
  const cwd = await mkdtemp(join(tmpdir(), 'itam-logs-'));
  try {
    const bundle = join(cwd, 'logs.tar.gz');
    const out = join(cwd, 'timeline.jsonl');
    await writeFile(join(cwd, 'manifest.json'), '{}');
    await writeFile(join(cwd, 'app.log'), '{"time":2000}\n');
    await writeFile(join(cwd, 'request.jsonl'), '{"time":1000}\n');
    await create({ cwd, gzip: true, file: bundle }, [
      'app.log',
      'manifest.json',
      'request.jsonl',
    ]);
    await expect(logsTimeline({ bundle, out })).resolves.toMatchObject({
      entries: 2,
      omitted: 0,
    });
    const lines = (await readFile(out, 'utf8')).trim().split('\n');
    expect(lines[0]).toContain('request.jsonl');
    expect(lines[1]).toContain('app.log');
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
});
