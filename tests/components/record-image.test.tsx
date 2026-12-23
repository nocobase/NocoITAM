import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { RecordImage } from '../../client/components/itam/record-image.js';

const uploaded = vi.hoisted(() => ({
  files: [] as File[],
  src: undefined as string | undefined,
}));

vi.mock('@nocobase/i18n/client', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock('@nocobase/app-client', async (original) => ({
  ...(await original<object>()),
  useOverlayBackDismiss: () => ({}),
  useService: () => ({
    repository: () => ({
      uploadOne: ({ file }: { file: File }) => {
        uploaded.files.push(file);
        return Promise.resolve({ record: { id: 'f1' } });
      },
    }),
  }),
}));
vi.mock('@nocobase/app-plugin-file/client', () => ({
  clientFileRepositoryManagerToken: Symbol('files'),
}));
vi.mock('../../client/lib/itam/images.js', () => ({
  IMAGE_REPOSITORY: 'itamFiles',
  useRecordImageUrl: () => uploaded.src,
}));

// No picture (2026-10-21): nothing for a reader; for whoever may edit, a
// frame that takes a chosen or a dropped image.
it('shows nothing to a reader when there is no picture', () => {
  const { container } = render(<RecordImage fileId={null} alt='Mouse' />);
  expect(container).toBeEmptyDOMElement();
});

it('uploads an image dropped on the empty frame', async () => {
  const onChange = vi.fn(() => Promise.resolve());
  render(
    <RecordImage fileId={null} alt='Mouse' editable onChange={onChange} />,
  );
  const frame = screen.getByRole('button', { name: /image\.upload/ });
  const picture = new File(['x'], 'mouse.png', { type: 'image/png' });
  await act(async () => {
    fireEvent.drop(frame, {
      dataTransfer: { files: [picture], types: ['Files'] },
    });
  });
  expect(uploaded.files).toEqual([picture]);
  expect(onChange).toHaveBeenCalledWith({ id: 'f1' });
});

it('says in the confirmation why a picture could not be removed, once', async () => {
  uploaded.src = 'blob:picture';
  const onChange = vi.fn(() => Promise.reject(new Error('Not allowed')));
  render(<RecordImage fileId='f1' alt='Mouse' editable onChange={onChange} />);
  const open = () =>
    fireEvent.click(screen.getByRole('button', { name: 'image.remove' }));
  open();
  const dialog = await screen.findByRole('dialog');
  await act(async () => {
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'image.remove' }),
    );
  });
  expect(within(dialog).getByRole('alert')).toHaveTextContent('Not allowed');
  // Opened again, it starts clean.
  fireEvent.click(
    within(dialog).getByRole('button', { name: 'actions.cancel' }),
  );
  expect(screen.queryByText('Not allowed')).toBeNull();
  open();
  expect(
    within(await screen.findByRole('dialog')).queryByRole('alert'),
  ).toBeNull();
  uploaded.src = undefined;
});
