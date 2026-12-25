import { ApiClientError } from '@nocobase/app-client';
import { renderWithApp } from '@nocobase/app-testing/client';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { InlineField } from '../../client/components/itam/inline-field.js';
import { RecordFormDialog } from '../../client/components/itam/record-form-dialog.js';
import type { FieldDefinition } from '../../client/lib/itam/fields.js';
import {
  registerErrorTranslator,
  translateServerMessage,
} from '../../client/lib/itam/server-errors.js';
import deDE from '../../client/locales/de-DE.js';
import enUS from '../../client/locales/en-US.js';
import esES from '../../client/locales/es-ES.js';
import frFR from '../../client/locales/fr-FR.js';
import idID from '../../client/locales/id-ID.js';
import jaJP from '../../client/locales/ja-JP.js';
import koKR from '../../client/locales/ko-KR.js';
import ptBR from '../../client/locales/pt-BR.js';
import ruRU from '../../client/locales/ru-RU.js';
import viVN from '../../client/locales/vi-VN.js';
import zhCN from '../../client/locales/zh-CN.js';
import zhTW from '../../client/locales/zh-TW.js';

const fields: readonly FieldDefinition[] = [
  { key: 'name', label: 'fields.name', type: 'text', required: true },
  { key: 'notes', label: 'fields.notes', type: 'textarea' },
];

/**
 * The translator the shell installs, reduced to what it does here: look the
 * key up in one locale and fill in its values.
 */
const LOCALES = {
  'en-US': enUS,
  'zh-CN': zhCN,
  'zh-TW': zhTW,
  'ja-JP': jaJP,
  'ko-KR': koKR,
  'vi-VN': viVN,
  'id-ID': idID,
  'es-ES': esES,
  'pt-BR': ptBR,
  'fr-FR': frFR,
  'de-DE': deDE,
  'ru-RU': ruRU,
} as const;

function useLocale(language: keyof typeof LOCALES): void {
  const copy: unknown = LOCALES[language];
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
  ['es-ES', 'Ubicación: no se encontró'],
  ['en-US', 'Location not found'],
] as const)(
  'names the missing record with its field label in %s',
  (language, expected) => {
    useLocale(language);
    expect(translateServerMessage('Location not found')).toBe(expected);
  },
);

/**
 * The names the server sends that no form field labels, each read in full in
 * every language: Parent, Entitlement, Person, File, Record and the two-word
 * Software product.
 */
const UNLABELLED_NOT_FOUND = {
  'en-US': [
    'Parent not found',
    'Entitlement not found',
    'Person not found',
    'File not found',
    'Record not found',
    'Software product not found',
  ],
  'zh-CN': [
    '上级不存在',
    '授权不存在',
    '人员不存在',
    '文件不存在',
    '记录不存在',
    '软件产品不存在',
  ],
  'zh-TW': [
    '上層不存在',
    '授權不存在',
    '人員不存在',
    '檔案不存在',
    '記錄不存在',
    '軟體產品不存在',
  ],
  'ja-JP': [
    '上位の項目が見つかりません',
    '利用権が見つかりません',
    '従業員が見つかりません',
    'ファイルが見つかりません',
    'レコードが見つかりません',
    'ソフトウェア製品が見つかりません',
  ],
  'ko-KR': [
    '상위 항목을 찾을 수 없습니다',
    '라이선스를 찾을 수 없습니다',
    '직원을 찾을 수 없습니다',
    '파일을 찾을 수 없습니다',
    '레코드를 찾을 수 없습니다',
    '소프트웨어 제품을 찾을 수 없습니다',
  ],
  'vi-VN': [
    'Không tìm thấy mục cha',
    'Không tìm thấy quyền sử dụng',
    'Không tìm thấy người',
    'Không tìm thấy tệp',
    'Không tìm thấy hồ sơ',
    'Không tìm thấy sản phẩm phần mềm',
  ],
  'id-ID': [
    'Induk tidak ditemukan',
    'Lisensi tidak ditemukan',
    'Orang tidak ditemukan',
    'File tidak ditemukan',
    'Catatan tidak ditemukan',
    'Produk perangkat lunak tidak ditemukan',
  ],
  'es-ES': [
    'Elemento superior no encontrado',
    'Licencia no encontrada',
    'Persona no encontrada',
    'Archivo no encontrado',
    'Registro no encontrado',
    'Producto de software no encontrado',
  ],
  'pt-BR': [
    'Item pai não encontrado',
    'Direito de uso não encontrado',
    'Pessoa não encontrada',
    'Arquivo não encontrado',
    'Registro não encontrado',
    'Produto de software não encontrado',
  ],
  'fr-FR': [
    'Élément parent introuvable',
    'Droit d’utilisation introuvable',
    'Personne introuvable',
    'Fichier introuvable',
    'Fiche introuvable',
    'Produit logiciel introuvable',
  ],
  'de-DE': [
    'Übergeordnetes Element nicht gefunden',
    'Nutzungsrecht nicht gefunden',
    'Person nicht gefunden',
    'Datei nicht gefunden',
    'Datensatz nicht gefunden',
    'Softwareprodukt nicht gefunden',
  ],
  'ru-RU': [
    'Родительский элемент не найден',
    'Лицензия не найдена',
    'Сотрудник не найден',
    'Файл не найден',
    'Запись не найдена',
    'Программный продукт не найден',
  ],
} as const;

const SENT_NOT_FOUND = UNLABELLED_NOT_FOUND['en-US'];

it.each(
  (Object.keys(UNLABELLED_NOT_FOUND) as (keyof typeof LOCALES)[]).flatMap(
    (language) =>
      SENT_NOT_FOUND.map(
        (message, index) =>
          [language, message, UNLABELLED_NOT_FOUND[language][index]] as const,
      ),
  ),
)('reads "%s: %s" in full', (language, message, expected) => {
  useLocale(language);
  expect(translateServerMessage(message)).toBe(expected);
});

it.each([
  [
    'zh-CN',
    [
      '人员不存在',
      '存放位置不存在',
      '名称必填',
      '名称必须唯一',
      'Gadget不存在',
      'gadget9必填',
    ],
  ],
  [
    'es-ES',
    [
      'Persona no encontrada',
      'Ubicación: no se encontró',
      'Nombre es obligatorio',
      'Nombre debe ser único',
      'Gadget: no se encontró',
      'gadget9 es obligatorio',
    ],
  ],
] as const)(
  'reads holder types, shared field names and unknown names in %s',
  (language, expected) => {
    useLocale(language);
    expect(
      [
        'person not found',
        'location not found',
        'Name is required',
        'name must be unique',
        'Gadget not found',
        'gadget9 is required',
      ].map((message) => translateServerMessage(message)),
    ).toEqual(expected);
  },
);

it('still reads a collection and its id as a missing record', () => {
  useLocale('zh-CN');
  expect(translateServerMessage('devices 42 not found')).toBe(
    '记录不存在（devices 42）',
  );
  // A position is identified by its name, which has no digit.
  expect(translateServerMessage('positions 经理 not found')).toBe(
    '记录不存在（positions 经理）',
  );
  // The whole known message still wins over the collection-and-id pattern.
  expect(translateServerMessage('Software product not found')).toBe(
    '软件产品不存在',
  );
});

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

const website = {
  key: 'website',
  type: 'url',
  label: 'fields.website',
} as const;
const urlMessage = 'Enter a valid HTTP or HTTPS URL';

it('points to each invalid web address on create and lets the editor correct it', async () => {
  const submit = vi.fn();
  await renderWithApp(
    <RecordFormDialog
      open
      onOpenChange={() => undefined}
      title='New manufacturer'
      fields={[
        website,
        { ...website, key: 'supportUrl', label: 'fields.supportUrl' },
      ]}
      onSubmit={submit}
    />,
    { namespace: 'itam', namespaces: { itam: enUS } },
  );
  const inputs = screen.getAllByRole('textbox');
  fireEvent.change(inputs[0], { target: { value: 'javascript:123' } });
  fireEvent.change(inputs[1], { target: { value: 'not an address' } });
  const create = screen.getByRole('button', { name: enUS.actions.create });
  fireEvent.click(create);
  expect(submit).not.toHaveBeenCalled();
  for (const input of inputs)
    expect(input.parentElement).toHaveTextContent(urlMessage);
  fireEvent.change(inputs[0], { target: { value: 'example.org' } });
  fireEvent.change(inputs[1], { target: { value: 'example.org:8443' } });
  fireEvent.click(create);
  expect(submit).toHaveBeenCalledTimes(1);
});

it('keeps the detail editor open with an actionable error on blur and Enter', async () => {
  const save = vi.fn();
  await renderWithApp(
    <InlineField
      field={website}
      display='Old address'
      value='ftp://old.example'
      onSave={save}
    />,
    { namespace: 'itam', namespaces: { itam: enUS } },
  );
  fireEvent.doubleClick(screen.getByText('Old address'));
  const input = screen.getByRole('textbox');
  fireEvent.change(input, { target: { value: 'mailto:a@example.org' } });
  fireEvent.blur(input);
  expect(screen.getByText(urlMessage)).toBeVisible();
  expect(input).toHaveValue('mailto:a@example.org');
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(save).not.toHaveBeenCalled();
  fireEvent.change(input, { target: { value: 'example.org:8443' } });
  fireEvent.keyDown(input, { key: 'Enter' });
  await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
});
