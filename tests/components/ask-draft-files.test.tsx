import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

import { useAskDraft } from '../../client/components/itam/ai/ask-draft.js';

// The ask box's own files run here; only the upload and the conversation it
// starts are the test's.
const state = vi.hoisted(() => ({
  start: vi.fn<(input: unknown) => Promise<unknown>>(),
}));
vi.mock('@nocobase/app-plugin-demo-mode/client', () => ({
  useDemoMode: () => false,
}));
vi.mock('@nocobase/app-client', async (original) => ({
  ...(await original<object>()),
  useToaster: () => ({ show: vi.fn() }),
}));
vi.mock('@nocobase/i18n/client', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock('../../client/lib/itam/ask.js', async (original) => ({
  ...(await original<object>()),
  useAgentReadiness: () => ({ state: 'ready', agent: { id: 'a1' } }),
  useAskAgents: () => ({ agents: [], agent: undefined, reset: vi.fn() }),
  useAskAgent: () => state.start,
}));
vi.mock('@nocobase/app-plugin-agents/client/chat', async (original) => ({
  ...(await original<object>()),
  useChatPanel: () => ({ open: false }),
  useChatAttachments: () => ({
    upload: (file: File) => Promise.resolve({ id: file.name }),
    discard: vi.fn(),
  }),
}));
vi.mock('@nocobase/app-plugin-file/client', async (original) => ({
  ...(await original<object>()),
  useFileUploadLimit: () => ({ maxFileSizeMb: 10 }),
}));

beforeEach(() => {
  state.start.mockReset();
});

it('gives the question and its files back when it was not sent', async () => {
  let refuse: (error: Error) => void = () => undefined;
  state.start.mockImplementation(
    () => new Promise((_resolve, reject) => (refuse = reject)),
  );
  const { result } = renderHook(() => useAskDraft(undefined, false));
  act(() => {
    result.current.setValue('What is this?');
    result.current.files.upload([new File(['x'], 'invoice.pdf')]);
  });
  await waitFor(() => expect(result.current.files.ready).toHaveLength(1));
  act(() => void result.current.send());
  expect(result.current.files.files).toEqual([]);
  await act(async () => refuse(new Error('Offline')));
  expect(result.current.value).toBe('What is this?');
  expect(result.current.files.files.map((file) => file.filename)).toEqual([
    'invoice.pdf',
  ]);
  // Sent again, it goes with the file.
  state.start.mockResolvedValue(undefined);
  await act(async () => void result.current.send());
  expect(state.start).toHaveBeenLastCalledWith(
    expect.objectContaining({
      text: 'What is this?',
      attachments: [{ id: 'invoice.pdf' }],
    }),
  );
  expect(result.current.files.files).toEqual([]);
});
