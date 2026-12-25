import type { ApiErrorBody } from './api.js';

/**
 * Prefer a localized message supplied by the server. Legacy English errors
 * are translated by exact message, by pattern for messages that
 * embed values, and by code for duplicates and missing records. Anything
 * unmatched is shown as sent.
 */
type Translate = (key: string, options?: Record<string, unknown>) => string;

let translate: Translate | undefined;

/** Installed by the application shell once translations are available. */
export function registerErrorTranslator(t: Translate): void {
  translate = t;
}

interface Pattern {
  readonly test: RegExp;
  readonly key: string;
  readonly params: readonly string[];
}

/**
 * Zod's own messages, which a route's input schema sends as `issues`: the
 * form shows each under its field, so they say what is wrong without naming
 * it. Matched on zod 4's English wording.
 */
const ZOD_PATTERNS: readonly Pattern[] = [
  {
    test: /^Invalid input: expected \w+, received undefined$/,
    key: 'zodRequired',
    params: [],
  },
  {
    test: /^Too small: expected string to have >=1 characters$/,
    key: 'zodRequired',
    params: [],
  },
  {
    test: /^Invalid input: expected int, received \w+$/,
    key: 'zodInteger',
    params: [],
  },
  {
    test: /^Invalid input: expected \w+, received \w+$/,
    key: 'zodInvalid',
    params: [],
  },
  {
    test: /^Too small: expected string to have >=(\d+) characters$/,
    key: 'zodMinLength',
    params: ['count'],
  },
  {
    test: /^Too big: expected string to have <=(\d+) characters$/,
    key: 'zodMaxLength',
    params: ['count'],
  },
  {
    test: /^Too small: expected number to be >=(-?[\d.]+)$/,
    key: 'zodMin',
    params: ['value'],
  },
  {
    test: /^Too small: expected number to be >(-?[\d.]+)$/,
    key: 'zodAbove',
    params: ['value'],
  },
  {
    test: /^Too big: expected number to be <=(-?[\d.]+)$/,
    key: 'zodMax',
    params: ['value'],
  },
  {
    test: /^Too big: expected number to be <(-?[\d.]+)$/,
    key: 'zodBelow',
    params: ['value'],
  },
  {
    test: /^Too small: expected array to have >=(\d+) items$/,
    key: 'zodMinItems',
    params: ['count'],
  },
  {
    test: /^Too big: expected array to have <=(\d+) items$/,
    key: 'zodMaxItems',
    params: ['count'],
  },
  { test: /^Invalid option: expected one of /, key: 'zodOption', params: [] },
  { test: /^Invalid email address$/, key: 'zodEmail', params: [] },
  { test: /^Invalid (?:URL|url)$/, key: 'zodUrl', params: [] },
  {
    test: /^Invalid (?:ISO )?(?:date|datetime)/,
    key: 'zodDate',
    params: [],
  },
];

const PATTERNS: readonly Pattern[] = [
  ...ZOD_PATTERNS,
  { test: /^Only (\d+) available$/, key: 'onlyAvailable', params: ['count'] },
  {
    test: /^Only (\d+) left to receive on this line$/,
    key: 'onlyLeftToReceive',
    params: ['count'],
  },
  {
    test: /^Only (\d+) seats? (?:are )?free$/,
    key: 'onlySeatsFree',
    params: ['count'],
  },
  {
    test: /^(.+) is already disposed$/,
    key: 'alreadyDisposed',
    params: ['device'],
  },
  {
    test: /^(.+) is already listed on (.+)$/,
    key: 'alreadyListed',
    params: ['device', 'disposal'],
  },
  {
    test: /^Records hold values in the field (.+); hide it instead of deleting it or changing its key$/,
    key: 'fieldKeyInUse',
    params: ['label'],
  },
  {
    test: /^Account (.+) already has a seat$/,
    key: 'accountHasSeat',
    params: ['account'],
  },
  {
    test: /^Operation "(.+)" is not allowed from status "(.*)"$/,
    key: 'operationNotAllowed',
    params: ['operation', 'status'],
  },
  {
    test: /^Cannot change the holder from status "(.*)"$/,
    key: 'holderStatus',
    params: ['status'],
  },
  { test: /^(\w+) not found$/, key: 'notFoundNamed', params: ['what'] },
  { test: /^(\w+) is required$/, key: 'fieldRequired', params: ['field'] },
  { test: /^(\w+) must be unique$/, key: 'duplicate', params: ['field'] },
  {
    test: /^Fields change only through operations: (.+)$/,
    key: 'lifecycleFields',
    params: ['fields'],
  },
  { test: /^Unknown files: (.+)$/, key: 'unknownFiles', params: ['files'] },
  {
    test: /^Not a receipt field: (.+)$/,
    key: 'notReceiptField',
    params: ['fields'],
  },
  // A known whole message ("Software product not found") is matched exactly
  // before these patterns; an id may be any word, such as a position's name.
  {
    test: /^(\w+) (\S+) not found$/,
    key: 'recordNotFound',
    params: ['collection', 'id'],
  },
];

const KNOWN_FIELD = /^[A-Za-z]+$/;

/** Reference fields whose label is not their name without `Id`. */
const FIELD_LABELS: Readonly<Record<string, string>> = {
  lenderVendorId: 'lender',
};

function fieldLabel(field: string): string {
  if (!translate || !KNOWN_FIELD.test(field)) return field;
  // `locationId` reads as its field, 存放位置, the way the form labels it;
  // `Location` in "Location not found" names the same field.
  const name = field.charAt(0).toLowerCase() + field.slice(1);
  for (const key of [
    FIELD_LABELS[name],
    name,
    name.endsWith('Id') ? name.slice(0, -2) : undefined,
  ]) {
    if (!key) continue;
    const label = translate(`fields.${key}`, { defaultValue: '' });
    if (label) return label;
  }
  return field;
}

export function translateServerMessage(message: string): string {
  if (!translate) return message;
  // "person not found" (a holder type) is the same message as "Person not found".
  for (const known of new Set([
    message,
    message.charAt(0).toUpperCase() + message.slice(1),
  ])) {
    const exact = translate(`serverErrors.messages.${known}`, {
      defaultValue: '',
    });
    if (exact) return exact;
  }
  for (const pattern of PATTERNS) {
    const match = pattern.test.exec(message);
    if (!match) continue;
    const params: Record<string, string> = {};
    pattern.params.forEach((name, index) => {
      const raw = match[index + 1] ?? '';
      params[name] =
        name === 'field' || name === 'what'
          ? fieldLabel(raw)
          : name === 'status'
            ? translate!(`enums.deviceStatus.${raw}`, { defaultValue: raw })
            : name === 'operation'
              ? translate!(`enums.deviceOperation.${raw}`, {
                  defaultValue: raw,
                })
              : raw;
    });
    const translated = translate(`serverErrors.patterns.${pattern.key}`, {
      defaultValue: '',
      ...params,
    });
    if (translated) return translated;
  }
  return message;
}

/** Returns the body with its messages translated where a translation exists. */
export function localizeErrorBody(body: ApiErrorBody): ApiErrorBody {
  if (body.localizedMessage?.message)
    return { ...body, message: body.localizedMessage.message };
  if (!translate) return body;
  return {
    ...body,
    message: body.message ? translateServerMessage(body.message) : body.message,
    issues: body.issues?.map((issue) => ({
      ...issue,
      message: translateServerMessage(issue.message),
    })),
  };
}
