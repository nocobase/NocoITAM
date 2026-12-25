import { inspect } from 'node:util';

import { expect, it, vi } from 'vitest';

import { provisionModelServices } from '../../server/providers/itam-agents/model-services.js';

/** What is logged when creating the configured service fails with this. */
async function loggedFor(failure: unknown): Promise<Error> {
  const warn = vi.fn();
  const app = {
    config: {
      get: () => ({
        main: {
          provider: 'openai',
          options: { apiKey: 'sk-secret-1' },
          enabledModels: [{ value: 'm1' }],
        },
      }),
    },
    container: { resolve: () => ({ getLogger: () => ({ warn }) }) },
  };
  const agents = {
    models: {
      services: {
        list: async () => [],
        create: () => Promise.reject(failure),
      },
    },
  };
  const made = await provisionModelServices(app as never, agents as never);
  expect(made).toEqual([]);
  const [fields, message] = warn.mock.calls[0] as [
    { service: string; err: Error },
    string,
  ];
  expect(message).toBe('model service not created');
  expect(fields.service).toBe('main');
  // `err` is the key the logger serializes an error under.
  expect(fields.err).toBeInstanceOf(Error);
  return fields.err;
}

it('logs why a model service was not created, without its key', async () => {
  const failure = Object.assign(
    new Error('Refused key sk-secret-1', {
      cause: new Error('insert ... sk-secret-1'),
    }),
    { name: 'Refused sk-secret-1', request: { apiKey: 'sk-secret-1' } },
  );
  const err = await loggedFor(failure);
  expect(err.name).toBe('Refused [redacted]');
  expect(err.message).toBe('Refused key [redacted]');
  expect((err.cause as Error).message).toBe('insert ... [redacted]');
  expect(inspect(err, { depth: null, showHidden: true })).not.toContain(
    'sk-secret-1',
  );
});

it('logs errors that cause each other', async () => {
  const failure = new Error('Refused sk-secret-1');
  const cause = new Error('closed', { cause: failure });
  failure.cause = cause;
  const err = await loggedFor(failure);
  expect(err.message).toBe('Refused [redacted]');
  const logged = err.cause as Error;
  expect(logged.message).toBe('closed');
  expect(logged.cause).toBeUndefined();
});
