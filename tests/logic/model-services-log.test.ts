import { expect, it, vi } from 'vitest';

import { provisionModelServices } from '../../server/providers/itam-agents/model-services.js';

it('logs why a model service was not created, without its key', async () => {
  const warn = vi.fn();
  const failure = Object.assign(
    new Error('Refused key sk-secret-1', {
      cause: new Error('insert ... sk-secret-1'),
    }),
    { request: { apiKey: 'sk-secret-1' } },
  );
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
  expect(fields.err.message).toBe('Refused key [redacted]');
  expect((fields.err.cause as Error).message).toBe('insert ... [redacted]');
  expect(JSON.stringify([fields.err, fields.err.stack])).not.toContain(
    'sk-secret-1',
  );
});
