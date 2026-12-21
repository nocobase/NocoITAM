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
  // One stage of the next reading that waits until the test lets it go.
  hold: undefined as undefined | 'documentText' | 'read' | 'match',
  held: undefined as undefined | (() => void),
}));

/** Answers at once, or waits when this is the stage being held. */
const answer = <T,>(stage: string, value: T): Promise<T> => {
  if (state.hold !== stage) return Promise.resolve(value);
  state.hold = undefined;
  return new Promise((resolve) => {
    state.held = () => resolve(value);
  });
};

vi.mock('@nocobase/i18n/client', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock('@nocobase/app-client', () => ({
  useOverlayBackDismiss: () => ({}),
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
      const text = input.path.endsWith('document-text');
      return answer(text ? 'documentText' : 'match', {
        data: text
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
    return answer('read', { reading: { lines: [] }, said: '' });
  },
}));

beforeEach(() => {
  state.forms = {};
  state.steward = true;
  state.asked = [];
  state.requests = [];
  state.upload = undefined;
  state.hold = undefined;
  state.held = undefined;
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

// Closed while a document was still being read, then opened again and asked
// with new material: whichever stage of the old reading answers late — the
// upload, the text, the model or the match — it fills nothing over the new.
it.each(['upload', 'documentText', 'read', 'match'] as const)(
  'keeps the new reading when the old one’s %s answers late',
  async (stage) => {
    const { hook, onFill } = capture();
    if (stage !== 'upload') state.hold = stage;
    act(() => {
      hook.result.current.organise('', new File(['quote'], 'quote.csv'));
    });
    if (stage !== 'upload')
      await act(async () => {
        state.upload?.({ record: { id: 'file-old' } });
      });
    act(() => {
      hook.result.current.release();
    });
    await act(async () => {
      hook.result.current.organise('Two laptops for the lab');
    });
    expect(onFill).toHaveBeenCalledTimes(1);
    expect(state.asked.at(-1)).toMatchObject({
      material: 'Two laptops for the lab',
    });
    const asked = state.asked.length;
    await act(async () => {
      if (stage === 'upload') state.upload?.({ record: { id: 'file-old' } });
      else state.held?.();
    });
    expect(onFill).toHaveBeenCalledTimes(1);
    expect(state.asked).toHaveLength(asked);
    expect(hook.result.current.phase).toBe('done');
    expect(hook.result.current.fileId).toBeUndefined();
  },
);
