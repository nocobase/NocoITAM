/**
 * 新建型号 / 新建软件产品 → AI 整理, as the server checks it
 * (`server/providers/itam/master-capture.ts`): the values that hold, a maker
 * not on the books, records that already exist, what to check, and where it
 * was read.
 */
export type MasterCaptureCollection = 'models' | 'softwareProducts';

export interface MasterCapture {
  /** A model's extended fields come under `attributes`, by template key. */
  readonly values: Readonly<Record<string, unknown>>;
  readonly manufacturerName: string | null;
  readonly duplicates: readonly {
    readonly id: string;
    readonly name: string;
  }[];
  /** Same maker, another wording of the name: possibly the same record. */
  readonly similar?: readonly {
    readonly id: string;
    readonly name: string;
  }[];
  readonly uncertain: readonly string[];
  readonly sources: readonly { readonly title: string; readonly url: string }[];
}

export const isMasterCaptureCollection = (
  collection: string,
): collection is MasterCaptureCollection =>
  collection === 'models' || collection === 'softwareProducts';

/** The form's key for an extended field kept on the model. */
export const attributeKey = (key: string): string => `attributes.${key}`;

/**
 * The form after a reading: every field the reading gave replaces what was
 * there, and nothing else changes. An adjustment hands the whole form back,
 * so a field the reader cleared on purpose stays cleared unless asked for.
 * Extended fields are form fields of their own (`attributes.<key>`).
 */
export function applyMasterCapture(
  values: Readonly<Record<string, unknown>>,
  capture: MasterCapture,
): Record<string, unknown> {
  const { attributes, ...rest } = capture.values;
  const next: Record<string, unknown> = { ...values, ...rest };
  if (attributes && typeof attributes === 'object')
    for (const [key, value] of Object.entries(attributes))
      next[attributeKey(key)] = value;
  return next;
}

/**
 * The record a form saves: its extended fields gathered back into
 * `attributes`, keeping only those the template still asks for (a category
 * changed after they were filled takes its fields with it).
 */
export function withAttributes(
  values: Readonly<Record<string, unknown>>,
  keys: readonly string[],
): Record<string, unknown> {
  const record: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(values))
    if (!key.startsWith('attributes.')) record[key] = value;
  const attributes = attributesOf(values, keys);
  if (Object.keys(attributes).length > 0) record.attributes = attributes;
  return record;
}

/** The extended fields a form holds that have a value, by their own keys. */
export function attributesOf(
  values: Readonly<Record<string, unknown>>,
  keys: readonly string[],
): Record<string, unknown> {
  const attributes: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(values)) {
    if (!key.startsWith('attributes.')) continue;
    const field = key.slice('attributes.'.length);
    if (keys.includes(field) && value !== null && value !== '')
      attributes[field] = value;
  }
  return attributes;
}

/**
 * The changes an edit saves (2026-12-17). `changes` holds only what differs
 * from the record; the extended fields are one stored object, so when any
 * of them changed the whole of it is sent from `values` — `{}` once the
 * last one is emptied — rather than only the parts that changed, which
 * would drop the others or, with nothing left, keep the old ones.
 */
export function withEditedAttributes(
  changes: Readonly<Record<string, unknown>>,
  values: Readonly<Record<string, unknown>>,
  keys: readonly string[],
): Record<string, unknown> {
  const record = withAttributes(changes, keys);
  delete record.attributes;
  if (Object.keys(changes).some((key) => key.startsWith('attributes.')))
    record.attributes = attributesOf(values, keys);
  return record;
}
