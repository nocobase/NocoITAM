import { NotificationTemplateRegistry } from '@nocobase/app-plugin-notification/server';
import { expect, it } from 'vitest';

import { itamMessages } from '../../server/providers/itam/notification-messages.js';
import { itamNotificationTemplates } from '../../server/providers/itam/notification-templates.js';
import {
  createItamNotifier,
  type TranslatableText,
} from '../../server/providers/itam/notifier.js';
import enUS from '../../server/locales/en-US.js';
import { adminIn, adminWording } from '../../client/locales/admin/index.js';
import adminDeDE from '../../client/locales/admin/de-DE.js';
import adminEsES from '../../client/locales/admin/es-ES.js';
import adminFrFR from '../../client/locales/admin/fr-FR.js';
import adminIdID from '../../client/locales/admin/id-ID.js';
import adminJaJP from '../../client/locales/admin/ja-JP.js';
import adminKoKR from '../../client/locales/admin/ko-KR.js';
import adminPtBR from '../../client/locales/admin/pt-BR.js';
import adminRuRU from '../../client/locales/admin/ru-RU.js';
import adminViVN from '../../client/locales/admin/vi-VN.js';
import adminZhTW from '../../client/locales/admin/zh-TW.js';

// ITAM's notifications in the template's notification templates directory
// (template 1.0.0-beta.92, 2026-11-10).

const strings = enUS.notifications as Record<string, string>;
/** The server's English, interpolated as i18next would. */
const translate = (_locale: string, text: TranslatableText): string =>
  'text' in text
    ? text.text
    : strings[text.key.replace('notifications.', '')]!.replace(
        /\{\{(\w+)\}\}/g,
        (_, name: string) => String(text.params?.[name] ?? ''),
      );

const registry = (): NotificationTemplateRegistry => {
  const result = new NotificationTemplateRegistry();
  for (const definition of itamNotificationTemplates({
    locales: ['en-US', 'zh-CN'],
    translate,
    channels: () => [
      { name: 'in-app', type: 'in-app', configured: true, enabled: null },
    ],
  }))
    result.register(definition);
  return result;
};

it('lists each scenario ITAM sends, and only those', () => {
  expect(
    registry()
      .list()
      .map((view) => view.id),
  ).toEqual([
    'itam.loan-overdue',
    'itam.leaver-recovery',
    'itam.comment-mentioned',
    'itam.comment-replied',
    'itam.purchase-requested',
    'itam.purchase-approved',
    'itam.purchase-rejected',
    'itam.disposal-requested',
    'itam.disposal-approved',
    'itam.disposal-rejected',
    'itam.audit-started',
  ]);
  for (const view of registry().list()) {
    expect(view.trigger).not.toBe('');
    expect(view.recipients).not.toBe('');
    expect(view.locales[0]).toBe('en-US');
    expect(view.channels).toEqual([
      { name: 'in-app', type: 'in-app', configured: true, enabled: null },
    ]);
  }
});

it('previews with the sending builder on synthetic values', async () => {
  const preview = await registry().preview('itam.loan-overdue', 'en-US');
  expect(preview?.synthetic).toBe(true);
  const sent = itamMessages.loanOverdue({
    deviceNo: 'DE-000123',
    date: '2026-01-15',
  });
  expect(preview?.content).toEqual({
    title: translate('en-US', sent.title),
    body: translate('en-US', sent.body),
  });
  expect(preview?.definition.title).toContain('{{deviceNo}}');
});

it('passes a comment through as its author wrote it', async () => {
  const preview = await registry().preview('itam.comment-mentioned', 'en-US');
  expect(preview?.content.title).toBe('Sam Example mentioned you on DE-000123');
  expect(preview?.content.body).toBe(
    'Could you check the battery before it goes out again?',
  );
});

// A send without its template counts under none (2026-12-23).
it('sends each message as its template', async () => {
  const sent: { kind: string; idempotencyKey: string }[] = [];
  const notifier = createItamNotifier((input) => {
    sent.push(input);
    return Promise.resolve();
  });
  await notifier.notify({
    key: 'order-1:submit',
    to: ['approver'],
    ...itamMessages.approvalRequested({
      subject: 'purchase',
      title: 'PO-000123',
    }),
  });
  expect(sent).toMatchObject([
    {
      kind: 'itam.purchase-requested',
      idempotencyKey: 'itam:order-1:submit:approver:in-app',
    },
  ]);
});

it('previews every template as the message sent under its id', async () => {
  for (const definition of itamNotificationTemplates({
    locales: ['en-US'],
    translate,
    channels: () => [],
  })) {
    const preview = await registry().preview(definition.id, 'en-US');
    expect(preview?.content.title).not.toBe('');
    expect(preview?.content.body).not.toContain('{{');
  }
  const rejected = await registry().preview('itam.disposal-rejected', 'en-US');
  expect(rejected?.content.title).toBe('Rejected: DP-000123 Worn-out monitors');
});

// The plugin's pages read each registered word by its key in the client's
// copy, in the reader's language (2026-12-09): every key is there in every
// language.
it('words every registered field by a key of the client copy, in every language', () => {
  const languages = [
    adminIn(adminWording, 0),
    adminIn(adminWording, 1),
    adminDeDE,
    adminEsES,
    adminFrFR,
    adminIdID,
    adminJaJP,
    adminKoKR,
    adminPtBR,
    adminRuRU,
    adminViVN,
    adminZhTW,
  ];
  const keys = itamNotificationTemplates({
    locales: ['en-US'],
    translate,
    channels: () => [],
  }).flatMap((definition) =>
    [
      definition.category,
      definition.name,
      definition.trigger,
      definition.recipients,
      definition.businessRule,
      definition.languagePolicy,
      ...definition.variables.map((variable) => variable.description),
    ].map((text) => {
      if (typeof text === 'string') throw new Error(`Not a key: ${text}`);
      expect(text.ns).toBe('itam');
      return text.key;
    }),
  );
  expect(keys).toHaveLength(11 * 6 + 22);
  for (const language of languages)
    for (const key of keys) {
      const value = key
        .replace(/^admin\./, '')
        .split('.')
        .reduce<unknown>(
          (node, part) => (node as Record<string, unknown> | undefined)?.[part],
          language,
        );
      expect({ key, type: typeof value }).toEqual({ key, type: 'string' });
    }
});

it.each(['purchase', 'disposal'] as const)(
  'tells the owner of a %s approved without a comment',
  async (subject) => {
    const sent: { title: string; body: string }[] = [];
    const notifier = createItamNotifier(
      async ({ messages }) => {
        const message = messages['in-app'];
        // As the in-app channel does.
        if (!message.title.trim() || !message.body.trim())
          throw new Error('In-app title and body are required.');
        sent.push({ title: message.title, body: message.body });
      },
      undefined,
      (text) => translate('en-US', text),
    );
    for (const comment of ['', '  ', 'Go ahead'])
      await notifier.deliver({
        key: `decided:${comment}`,
        to: ['owner'],
        ...itamMessages.approvalDecided({
          subject,
          outcome: 'approved',
          title: 'PO-000001',
          comment,
        }),
      });
    expect(sent.map((message) => message.body)).toEqual([
      'The approver left no comment',
      'The approver left no comment',
      'Go ahead',
    ]);
  },
);
