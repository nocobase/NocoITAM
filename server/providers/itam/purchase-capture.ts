import { matchRows, type ReadAccess } from './matching.js';
import type { ApproverDirectory } from './approvers.js';
import type { DatabaseManager } from '@nocobase/db';

import type { LineItemType } from './procurement.js';
import { normalizeCode } from './receipt-plan.js';

/**
 * 新建采购单 → AI 整理: the assistant reads what the requester pasted or
 * uploaded (a quote, a colleague's email, a spreadsheet) and hands its
 * reading to the create dialog through the page tool `fillPurchaseOrder`.
 * Nothing it says is taken on its word: the ids it picked are checked to
 * exist, and what it only named — a vendor, a department, a line's part code
 * or product name — is matched here against the master data, by rules the
 * requester can predict. What matches nothing is handed back as unmatched,
 * never forced onto the nearest record. Nothing is saved: the dialog shows
 * the result for the requester to check, complete and save.
 */
interface CaptureLineInput {
  readonly itemType?: string | null;
  readonly modelId?: string | null;
  readonly softwareProductId?: string | null;
  readonly description?: string | null;
  readonly partCode?: string | null;
  readonly quantity?: number | null;
  readonly unitPrice?: number | null;
  readonly uncertain?: boolean | null;
  readonly source?: string | null;
}

/** A form field as AI 整理 filled it (`client/lib/itam/capture-fields.ts`). */
interface CaptureFieldInput {
  readonly key: string;
  readonly type: string;
  /** The register a reference names: one of `REFERENCE_REGISTERS`. */
  readonly reference?: string | null;
  /** A choice's values. */
  readonly options?: readonly string[] | null;
}

export interface CaptureInput {
  /** The form's fields, and what the reading put in them by key. */
  readonly fields?: readonly CaptureFieldInput[];
  readonly values?: Readonly<Record<string, string | null>>;
  readonly lines?: readonly CaptureLineInput[];
  readonly uncertain?: readonly string[];
}

interface CapturedLine {
  readonly itemType: LineItemType;
  readonly modelId: string | null;
  readonly softwareProductId: string | null;
  readonly quantity: number;
  readonly unitPrice: number | null;
  /** The assistant was not sure of the item it picked. */
  readonly uncertain: boolean;
  readonly description: string | null;
}

interface UnmatchedLine {
  readonly description: string;
  readonly partCode: string | null;
  readonly quantity: number;
  readonly unitPrice: number | null;
  readonly source: string | null;
  /**
   * What the assistant read it as — a software line says `perpetual` or
   * `subscription` — so the dialog offers a software product to pick or
   * create rather than a model. Null when it did not say.
   */
  readonly itemType: LineItemType | null;
}

export interface PurchaseCapture {
  /** The create dialog's header fields, only those the text gave. */
  readonly values: Readonly<Record<string, string>>;
  readonly lines: readonly CapturedLine[];
  readonly unmatched: readonly UnmatchedLine[];
  /**
   * A reference the text names that matches nothing on the books, by the
   * field's key: a vendor to create, a department or an owner to pick.
   */
  readonly unplaced: Readonly<Record<string, string>>;
  /** Header fields filled but not certain (`reason`, `vendorId`, …). */
  readonly uncertain: readonly string[];
}

const HARDWARE = new Set<string>([
  'device',
  'accessory',
  'consumable',
  'component',
]);
const ENTITLEMENT = new Set<string>(['perpetual', 'subscription']);
const KNOWN_TYPES = new Set<string>([...HARDWARE, ...ENTITLEMENT]);
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** A name as compared: case, spaces and punctuation do not tell two apart. */
export const bareName = (value: string | null | undefined): string =>
  (value ?? '').toLowerCase().replace(/[\s\p{P}\p{S}]/gu, '');

const clip = (value: string | null | undefined, limit: number): string =>
  (value ?? '').trim().slice(0, limit);

/**
 * The one record a name means: the same name, else the only one whose name
 * contains it or is contained in it. Two candidates are no answer.
 */
export function byName<
  T extends { readonly id: string; readonly name: string },
>(rows: readonly T[], name: string): T | undefined {
  const wanted = bareName(name);
  if (wanted.length < 2) return undefined;
  const same = rows.filter((row) => bareName(row.name) === wanted);
  if (same.length === 1) return same[0];
  if (same.length > 1) return undefined;
  const near = rows.filter((row) => {
    const have = bareName(row.name);
    return have.length >= 2 && (have.includes(wanted) || wanted.includes(have));
  });
  return near.length === 1 ? near[0] : undefined;
}

/**
 * The one model whose part code a misread code starts with. Text taken out
 * of a PDF table can run the next column into a code — "CT32G56C46S5" and
 * its quantity "4" came out as "CT32G56C46S54" (found testing 2026-10-06) —
 * so a printed code no model holds is matched to the single model code it
 * begins with, when that code is long enough to mean something and leaves
 * at most three characters over. The line is then marked 请核对.
 */
function modelByCodePrefix<T extends { readonly code: string | null }>(
  models: readonly T[],
  code: string,
): T | undefined {
  if (code.length < 7) return undefined;
  const near = models.filter((model) => {
    const own = normalizeCode(model.code);
    return (
      own.length >= 6 &&
      code.length > own.length &&
      code.length - own.length <= 3 &&
      code.startsWith(own)
    );
  });
  return near.length === 1 ? near[0] : undefined;
}

interface CaptureAccess {
  read: ReadAccess;
  directory: ApproverDirectory;
}

interface ModelRow {
  readonly id: string;
  readonly name: string;
  readonly code: string | null;
  readonly appliesTo: string;
  readonly manufacturer: string | null;
}

export async function matchPurchaseCapture(
  database: DatabaseManager,
  input: CaptureInput,
  access: CaptureAccess,
): Promise<PurchaseCapture> {
  // Separate reads keep each scope on its own table and a hidden maker
  // cannot contribute a name to the matching algorithm.
  const [records, categories, manufacturers, products] = await Promise.all([
    matchRows<{
      id: string;
      name: string;
      categoryId: string;
      code?: string;
      manufacturerId?: string;
    }>(
      database,
      access.read,
      'models',
      ['name', 'categoryId'],
      ['code', 'manufacturerId'],
    ),
    matchRows<{ id: string; appliesTo: string }>(
      database,
      access.read,
      'categories',
      ['appliesTo'],
    ),
    matchRows<{ id: string; name: string }>(
      database,
      access.read,
      'manufacturers',
      ['name'],
    ),
    matchRows<{ id: string; name: string }>(
      database,
      access.read,
      'softwareProducts',
      ['name'],
    ),
  ]);
  const kinds = new Map(categories.map((row) => [row.id, row.appliesTo]));
  const makers = new Map(manufacturers.map((row) => [row.id, row.name]));
  const models: ModelRow[] = [];
  for (const row of records) {
    const appliesTo = kinds.get(row.categoryId);
    if (appliesTo)
      models.push({
        ...row,
        appliesTo,
        code: row.code ?? null,
        manufacturer: makers.get(row.manufacturerId ?? '') ?? null,
      });
  }
  const { values, unplaced } = await resolveFields(
    database,
    input.fields ?? [],
    input.values ?? {},
    access,
  );

  const lines: CapturedLine[] = [];
  const unmatched: UnmatchedLine[] = [];
  for (const line of (input.lines ?? []).slice(0, 200)) {
    const quantity = Math.min(
      10000,
      Math.max(1, Math.round(Number(line.quantity) || 1)),
    );
    const price = Number(line.unitPrice);
    const unitPrice =
      line.unitPrice !== null &&
      line.unitPrice !== undefined &&
      Number.isFinite(price) &&
      price >= 0
        ? price
        : null;
    const text = clip(line.description, 500);
    const partCode = clip(line.partCode, 128) || null;
    // A part code printed on the document is the surest evidence there is,
    // so it decides before the assistant's own pick; then the pick, when it
    // names a real record; then the name, when exactly one record has it.
    const code = normalizeCode(partCode);
    const coded = code
      ? models.filter((model) => normalizeCode(model.code) === code)
      : [];
    const picked = models.find((row) => row.id === line.modelId);
    // A code nobody holds may be one misread off the page; only then, and
    // only when the assistant named no record itself.
    const prefixed =
      code && coded.length === 0 && !picked
        ? modelByCodePrefix(models, code)
        : undefined;
    const model =
      (coded.length === 1 ? coded[0] : undefined) ??
      picked ??
      prefixed ??
      (line.softwareProductId ? undefined : modelByName(models, text));
    const product = model
      ? undefined
      : (products.find((row) => row.id === line.softwareProductId) ??
        productByName(products, text));
    if (model && HARDWARE.has(model.appliesTo))
      lines.push({
        itemType: model.appliesTo as LineItemType,
        modelId: model.id,
        softwareProductId: null,
        quantity,
        unitPrice,
        uncertain: Boolean(line.uncertain) || model === prefixed,
        description: text || null,
      });
    else if (product)
      lines.push({
        // A product is bought for good or by subscription; the text says
        // which, and a subscription is the common case when it does not.
        itemType: (ENTITLEMENT.has(clip(line.itemType, 32))
          ? clip(line.itemType, 32)
          : 'subscription') as LineItemType,
        modelId: null,
        softwareProductId: product.id,
        quantity,
        unitPrice,
        uncertain: Boolean(line.uncertain),
        description: text || null,
      });
    else if (text || partCode)
      unmatched.push({
        description: text || partCode || '',
        partCode,
        quantity,
        unitPrice,
        source: clip(line.source, 200) || null,
        itemType: KNOWN_TYPES.has(clip(line.itemType, 32))
          ? (clip(line.itemType, 32) as LineItemType)
          : null,
      });
  }

  const filled = new Set(Object.keys(values));
  return {
    values,
    lines,
    unmatched,
    unplaced,
    // Only fields it filled, by the form's own keys.
    uncertain: [
      ...new Set((input.uncertain ?? []).filter((key) => filled.has(key))),
    ],
  };
}

/**
 * The registers a form's reference may name, as AI 整理 matches them: a
 * name the reading gives is the one record with it, never the nearest.
 * Users are the accounts that can sign in, matched by name or sign-in.
 */
const register =
  (collection: string) => (database: DatabaseManager, access: CaptureAccess) =>
    matchRows<{ id: string; name: string }>(database, access.read, collection, [
      'name',
    ]);

const REFERENCE_REGISTERS: Readonly<
  Record<
    string,
    (
      database: DatabaseManager,
      access: CaptureAccess,
    ) => Promise<readonly { id: string; name: string; aliases?: string[] }[]>
  >
> = {
  vendors: register('vendors'),
  departments: register('departments'),
  locations: register('locations'),
  // Owner candidates follow the ITAM user picker, including departures.
  users: async (database, { directory }) => {
    const assigned = [...(await directory.rolesOf(true)).keys()];
    const left = await directory.leftUserIds(assigned);
    const candidates = assigned.filter((id) => !left.has(id));
    if (!candidates.length) return [];
    return (
      await database
        .query()
        .selectFrom('user')
        .select(['id', 'name', 'username'])
        .where('id', 'in', candidates)
        .where('deletedAt', 'is', null)
        .where('disabledAt', 'is', null)
        .execute<{
          id: string;
          name: string | null;
          username: string | null;
        }>()
    ).map((row) => ({
      id: row.id,
      name: row.name ?? '',
      aliases: row.username ? [row.username] : [],
    }));
  },
};

/**
 * The names a reference field's register holds, for AI 整理 to pick the one
 * the material means (2026-10-30): "marketing team" is 市场部, 東京 is 东京.
 * Undefined for a register it does not match against, or one too long to
 * list, where the reading writes the name as the material does.
 */
export async function referenceNames(
  database: DatabaseManager,
  reference: string,
  access: CaptureAccess,
): Promise<string[] | undefined> {
  const load = REFERENCE_REGISTERS[reference];
  if (!load) return undefined;
  const names = (await load(database, access))
    .map((row) => row.name)
    .filter((name) => name !== '');
  return names.length <= REFERENCE_NAMES_LIMIT ? names : undefined;
}

const REFERENCE_NAMES_LIMIT = 300;

/**
 * The form's values from what AI 整理 read (2026-10-29): each field the form
 * sent, by its type — a choice only one of its options, a date only a date,
 * a currency only a code, a reference the record it names. What a reference
 * names that the books do not hold comes back as unplaced, never forced.
 */
async function resolveFields(
  database: DatabaseManager,
  fields: readonly CaptureFieldInput[],
  read: Readonly<Record<string, string | null>>,
  access: CaptureAccess,
): Promise<{
  values: Record<string, string>;
  unplaced: Record<string, string>;
}> {
  const values: Record<string, string> = {};
  const unplaced: Record<string, string> = {};
  const registers = new Map<
    string,
    Promise<readonly { id: string; name: string; aliases?: string[] }[]>
  >();
  const registerOf = (name: string) => {
    const load = REFERENCE_REGISTERS[name];
    if (!load) return undefined;
    if (!registers.has(name)) registers.set(name, load(database, access));
    return registers.get(name);
  };
  for (const field of fields.slice(0, 50)) {
    const raw = clip(read[field.key], 20000);
    if (!raw) continue;
    switch (field.type) {
      case 'select':
        if ((field.options ?? []).includes(raw)) values[field.key] = raw;
        break;
      case 'date':
        if (DATE.test(raw)) values[field.key] = raw;
        break;
      case 'currency': {
        const code = raw.toUpperCase();
        if (/^[A-Z]{3}$/.test(code)) values[field.key] = code;
        break;
      }
      case 'number':
      case 'money': {
        const number = Number(raw.replace(/[,\s]/g, ''));
        if (Number.isFinite(number)) values[field.key] = String(number);
        break;
      }
      case 'reference': {
        const rows = await registerOf(field.reference ?? '');
        if (!rows) break;
        const name = clip(raw, 255);
        const record =
          rows.find((row) => row.id === raw) ??
          rows.find((row) =>
            (row.aliases ?? []).some(
              (alias) => bareName(alias) === bareName(name),
            ),
          ) ??
          byName(rows, name);
        if (record) values[field.key] = record.id;
        else unplaced[field.key] = name;
        break;
      }
      case 'text':
      case 'textarea':
        values[field.key] = raw;
        break;
      default:
        break;
    }
  }
  return { values, unplaced };
}

/**
 * A product by its name, or by its name followed by an edition or a plan
 * (2026-10-28): a quote says "Microsoft 365 商业标准版" or "Zoom Workplace
 * Pro", and the register keeps the product, "Microsoft 365", whose
 * entitlements are those editions. Of the products a name starts with, the
 * longest counts, so "Adobe Acrobat Pro" is Adobe Acrobat, not Adobe.
 */
function productByName<
  T extends { readonly id: string; readonly name: string },
>(rows: readonly T[], name: string): T | undefined {
  const wanted = bareName(name);
  if (!wanted) return undefined;
  const same = rows.filter((row) => bareName(row.name) === wanted);
  if (same.length > 0) return same.length === 1 ? same[0] : undefined;
  const prefixed = rows
    .map((row) => ({ row, bare: bareName(row.name) }))
    .filter(({ bare }) => bare.length >= 4 && wanted.startsWith(bare));
  const longest = Math.max(0, ...prefixed.map(({ bare }) => bare.length));
  const best = prefixed.filter(({ bare }) => bare.length === longest);
  return best.length === 1 ? best[0]?.row : undefined;
}

/**
 * A model by its name, with or without its maker in front ("Apple MacBook
 * Pro 14 (M3)"). Only an identical name counts: "MacBook Pro 14 M4" must not
 * become the M3 the books happen to hold.
 */
function modelByName(
  models: readonly ModelRow[],
  name: string,
): ModelRow | undefined {
  const wanted = bareName(name);
  if (!wanted) return undefined;
  const same = models.filter(
    (model) =>
      bareName(model.name) === wanted ||
      bareName(`${model.manufacturer ?? ''}${model.name}`) === wanted,
  );
  return same.length === 1 ? same[0] : undefined;
}
