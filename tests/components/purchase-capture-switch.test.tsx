import { act, renderHook } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

import { usePurchaseOrderCapture } from '../../client/lib/itam/use-purchase-capture.js';

const state = vi.hoisted(() => ({
  // 表单整理's switch per form, as the AI status reports it.
  forms: {} as Record<string, boolean>,
  steward: true,
  asked: [] as { task: string }[],
  requests: [] as { path: string }[],
  upload: undefined as
    undefined | ((value: { record: { id: string } }) => void),
}));

vi.mock('@nocobase/i18n/client', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock('@nocobase/app-client', () => ({
  createUuid: () => Math.random().toString(36).slice(2),
  // The upload waits until the test lets it finish.
  useService: () => ({
    repository: () => ({
      uploadOne: () =>
        new Promise((resolve) => {
          state.upload = resolve;
        }),
    }),
  }),
}));
vi.mock('@nocobase/app-plugin-file/client', () => ({
  clientFileRepositoryManagerToken: Symbol('files'),
}));
vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ invalidateQueries: () => Promise.resolve() }),
}));
vi.mock('../../client/lib/itam/api.js', () => ({
  useApi: () => ({
    request: (input: { path: string }) => {
      state.requests.push(input);
      return Promise.resolve({
        data: input.path.endsWith('document-text')
          ? { text: 'Three laptops' }
          : { values: {}, lines: [], unmatched: [], uncertain: [] },
      });
    },
  }),
}));
vi.mock('../../client/lib/itam/ai-chat.js', () => ({
  // Asset Steward's switch: it must not decide whether a form is read.
  useItamAi: () => ({ available: state.steward }),
  useFormAi: (task: string) => ({ available: state.forms[task] !== false }),
  useAiReading: () => (input: { task: string }) => {
    state.asked.push(input);
    return Promise.resolve({ reading: { lines: [] }, said: '' });
  },
}));

beforeEach(() => {
  state.forms = {};
  state.steward = true;
  state.asked = [];
  state.requests = [];
  state.upload = undefined;
});

const capture = (orderId?: string) => {
  const onFill = vi.fn();
  const hook = renderHook(() =>
    usePurchaseOrderCapture({
      form: () => ({ header: {}, lines: [] }),
      onFill,
      ...(orderId ? { orderId } : {}),
    }),
  );
  return { hook, onFill };
};

it('follows the purchase form’s own switch, not Asset Steward’s', async () => {
  state.steward = false;
  const { hook, onFill } = capture();
  expect(hook.result.current.available).toBe(true);
  await act(async () => {
    hook.result.current.organise('Three laptops');
  });
  expect(state.asked).toEqual([
    expect.objectContaining({ task: 'purchaseOrder' }),
  ]);
  expect(onFill).toHaveBeenCalledTimes(1);
});

it('offers nothing when 表单整理 is off for the purchase form', async () => {
  state.forms = { purchaseOrder: false };
  const { hook } = capture();
  expect(hook.result.current.available).toBe(false);
  await act(async () => {
    hook.result.current.organise('Three laptops');
  });
  expect(state.asked).toHaveLength(0);
});

it('follows the draft lines’ switch when reading into a draft', () => {
  state.forms = { purchaseLines: false };
  expect(capture('po-1').hook.result.current.available).toBe(false);
  expect(capture().hook.result.current.available).toBe(true);
});

// Closing the dialog while the document is still uploading: the upload's
// late answer reads nothing and fills nothing.
it('drops a document that finishes uploading after the dialog closed', async () => {
  const { hook, onFill } = capture();
  const file = new File(['quote'], 'quote.pdf');
  act(() => {
    hook.result.current.organise('', file);
  });
  expect(hook.result.current.phase).toBe('uploading');
  act(() => {
    hook.result.current.release();
  });
  await act(async () => {
    state.upload?.({ record: { id: 'file-1' } });
  });
  expect(state.requests).toHaveLength(0);
  expect(state.asked).toHaveLength(0);
  expect(onFill).not.toHaveBeenCalled();
  expect(hook.result.current.fileId).toBeUndefined();
  // Opened again, it is ready for new material.
  expect(hook.result.current.busy).toBe(false);
});

it('reads an uploaded document while the dialog is open', async () => {
  const { hook, onFill } = capture();
  const file = new File(['quote'], 'quote.pdf');
  act(() => {
    hook.result.current.organise('', file);
  });
  await act(async () => {
    state.upload?.({ record: { id: 'file-1' } });
  });
  expect(state.asked).toEqual([
    expect.objectContaining({ task: 'purchaseOrder' }),
  ]);
  expect(onFill).toHaveBeenCalledTimes(1);
  expect(hook.result.current.fileId).toBe('file-1');
});
