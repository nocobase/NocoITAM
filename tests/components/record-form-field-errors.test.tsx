import { ApiClientError } from '@nocobase/app-client';
import { renderWithApp } from '@nocobase/app-testing/client';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { RecordFormDialog } from '../../client/components/itam/record-form-dialog.js';
import type { FieldDefinition } from '../../client/lib/itam/fields.js';
import {
  registerErrorTranslator,
  translateServerMessage,
} from '../../client/lib/itam/server-errors.js';
import enUS from '../../client/locales/en-US.js';
import zhCN from '../../client/locales/zh-CN.js';

const fields: readonly FieldDefinition[] = [
  { key: 'name', label: 'fields.name', type: 'text', required: true },
  { key: 'notes', label: 'fields.notes', type: 'textarea' },
];

/**
 * The translator the shell installs, reduced to what it does here: look the
 * key up in one locale and fill in its values.
 */
function useLocale(language: 'en-US' | 'zh-CN'): void {
  const copy: unknown = language === 'zh-CN' ? zhCN : enUS;
  registerErrorTranslator((key, options = {}) => {
    const found = key
      .split('.')
      .reduce<unknown>(
        (node, part) =>
          node && typeof node === 'object'
            ? (node as Record<string, unknown>)[part]
            : undefined,
        copy,
      );
    if (typeof found !== 'string') return String(options.defaultValue ?? key);
    return found.replace(/\{\{(\w+)\}\}/g, (_, name: string) =>
      String(options[name] ?? ''),
    );
  });
}

afterEach(() => {
  registerErrorTranslator(undefined as never);
});

/** The body a route's input schema answers with (`errorResponse`). */
const rejection = (body: Record<string, unknown>) =>
  new ApiClientError('Invalid input', {
    status: 400,
    payload: { error: body },
  });

it.each([
  ['zh-CN', '最多 255 个字符', '请填写此项'],
  ['en-US', 'Enter at most 255 characters', 'This field is required'],
] as const)(
  'shows a rejected value under its field in %s and keeps the input',
  async (language, tooLong, required) => {
    useLocale(language);
    const onSubmit = vi.fn();
    await renderWithApp(
      <RecordFormDialog
        open
        onOpenChange={() => undefined}
        title='New consumable'
        fields={fields}
        initial={{ name: 'Toner', notes: 'Second floor' }}
        error={rejection({
          code: 'VALIDATION',
          message: 'Invalid input',
          issues: [
            {
              path: 'name',
              message: 'Too big: expected string to have <=255 characters',
            },
            {
              path: 'notes',
              message: 'Invalid input: expected string, received undefined',
            },
          ],
        })}
        onSubmit={onSubmit}
      />,
      { namespace: 'itam', namespaces: { itam: enUS } },
    );
    const name = screen.getByRole('textbox', { name: /name/i });
    // Under the field it is about, in the interface's language.
    expect(name.parentElement).toHaveTextContent(tooLong);
    expect(
      screen.getByText(required).parentElement?.querySelector('textarea'),
    ).toHaveValue('Second floor');
    expect(screen.queryByText(/Too big|Invalid input/)).toBeNull();
    expect(name).toHaveValue('Toner');
    fireEvent.click(screen.getByRole('button', { name: enUS.actions.create }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  },
);

it('keeps a rejection about a field the form does not show', async () => {
  useLocale('en-US');
  await renderWithApp(
    <RecordFormDialog
      open
      onOpenChange={() => undefined}
      title='New consumable'
      fields={fields}
      initial={{ name: 'Toner' }}
      error={rejection({
        code: 'VALIDATION',
        message: 'Category does not apply to this kind',
        field: 'categoryId',
      })}
      onSubmit={() => undefined}
    />,
    { namespace: 'itam', namespaces: { itam: enUS } },
  );
  expect(
    screen.getByText('Category does not apply to this kind'),
  ).toBeVisible();
});

it('translates zod 4 messages and leaves others alone', async () => {
  useLocale('zh-CN');
  expect(
    translateServerMessage(
      'Invalid input: expected string, received undefined',
    ),
  ).toBe('请填写此项');
  expect(
    translateServerMessage('Too small: expected string to have >=1 characters'),
  ).toBe('请填写此项');
  expect(translateServerMessage('Too small: expected number to be >=0')).toBe(
    '不能小于 0',
  );
  expect(
    translateServerMessage('Invalid input: expected int, received number'),
  ).toBe('请输入整数');
  expect(
    translateServerMessage('Invalid option: expected one of "a"|"b"'),
  ).toBe('请从列表中选择');
  expect(translateServerMessage('Something else')).toBe('Something else');
});

it.each([
  ['zh-CN', '存放位置不存在'],
  ['en-US', 'Location not found'],
] as const)(
  'names the missing record with its field label in %s',
  (language, expected) => {
    useLocale(language);
    expect(translateServerMessage('Location not found')).toBe(expected);
  },
);

it('consumes a rejected save the form shows instead of leaving it unhandled', async () => {
  useLocale('zh-CN');
  const rejected = rejection({
    code: 'VALIDATION',
    message: 'Location not found',
    field: 'locationId',
  });
  const unhandled = vi.fn();
  process.on('unhandledRejection', unhandled);
  try {
    const onSubmit = vi.fn().mockRejectedValue(rejected);
    await renderWithApp(
      <RecordFormDialog
        open
        onOpenChange={() => undefined}
        title='New consumable'
        fields={fields}
        initial={{ name: 'Toner' }}
        error={rejected}
        onSubmit={onSubmit}
      />,
      { namespace: 'itam', namespaces: { itam: enUS } },
    );
    expect(screen.getByText('存放位置不存在')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: enUS.actions.create }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(unhandled).not.toHaveBeenCalled();
  } finally {
    process.off('unhandledRejection', unhandled);
  }
});
