import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { useState } from 'react';
import { Link, MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, expect, it, vi } from 'vitest';

import type { ItamRecord } from '../../client/lib/itam/api.js';
import type { DomainConfig } from '../../client/lib/itam/domain.js';
import { DomainDetailPage } from '../../client/pages/itam/domain-detail.js';
import { purchaseOrderDomain } from '../../client/pages/itam/procurement/po-domain.js';
import { disposalDomain } from '../../client/pages/itam/disposals/disposal-domain.js';
import { entitlementDomain } from '../../client/pages/itam/entitlements/entitlement-domain.js';
import { auditDomain } from '../../client/pages/itam/audits/audit-domain.js';
import { DISPOSAL_FIELDS } from '../../client/lib/itam/operations.js';

const state = vi.hoisted(() => ({
  record: { id: 'record' } as ItamRecord,
  allowed: true,
  /** Fields the reader's role may not write, though it updates the record. */
  refused: [] as string[],
  save: vi.fn(),
}));
// Not root: a record's own deletable rule decides (2026-10-30).
vi.mock('@nocobase/app-plugin-authorization/client', () => ({
  useCan: () => ({ can: false, isPending: false }),
}));
vi.mock('@nocobase/i18n/client', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: 'en-US' },
  }),
}));
vi.mock('../../client/lib/itam/api.js', () => ({
  // The purchase order's strip asks who was asked to approve.
  useApi: () => ({ request: vi.fn(() => Promise.resolve({ data: [] })) }),
  useItamRecord: () => ({ data: state.record }),
  // The extended-fields section reads the record's category template; these
  // records name no category, so it renders nothing.
  masterDataPath: (collection: string) => `itam/master/${collection}`,
  useItamMutations: () => ({ update: { mutateAsync: state.save }, remove: {} }),
  useDeleteImpact: () => ({}),
  useRelatedCounts: () => [],
  useRowCounts: () => [],
}));
// The page offers its record to the assistant, whose runtime is not mounted.
// 等你决定 asks the work agents' API; these pages' tests are about the record.
vi.mock('../../client/components/itam/ai/approval-decisions.js', () => ({
  createApprovalDecisions: () => () => null,
}));
vi.mock('../../client/lib/itam/ai-chat.js', () => ({
  useAiPageContext: () => ({ available: false, ask: () => undefined }),
}));
vi.mock('../../client/lib/itam/permissions.js', () => ({
  useCollectionPermissions: () => ({ update: state.allowed, delete: false }),
  useCanWriteFields: () => (keys: readonly string[]) =>
    state.allowed && keys.every((key) => !state.refused.includes(key)),
  // A purchase order is edited by the side that raised it, so the page has
  // to know who is reading; these records name 'u1' as their 负责人.
  useCurrentUserId: () => 'u1',
}));
vi.mock('@tanstack/react-query', async (importOriginal) => ({
  // The rest as it is: @nocobase/app-client builds its query client from it.
  ...(await importOriginal<typeof import('@tanstack/react-query')>()),
  useQuery: () => ({ data: undefined }),
}));
vi.mock('../../client/lib/itam/attachments.js', () => ({
  useAttachmentGroups: () => ({}),
  attachmentCount: () => 0,
}));
vi.mock('../../client/lib/itam/references.js', () => ({
  useReferenceNames: () => ({
    users: new Map([
      ['u1', 'Alex'],
      ['u2', 'Morgan'],
    ]),
    vendors: new Map([['v1', 'Acme Supply']]),
    locations: new Map([['l1', 'Headquarters']]),
    devices: new Map([['d1', 'Laptop 001']]),
  }),
  referenceRoute: (collection: string) => collection,
}));
vi.mock('../../client/components/itam/field-input.js', () => ({
  FieldInput: () => <input aria-label='editor' />,
}));
function show(domain: DomainConfig) {
  return render(
    <MemoryRouter initialEntries={['/records/record/content']}>
      <Routes>
        <Route
          path='/records/:id'
          element={
            <DomainDetailPage
              domain={{
                ...domain,
                Actions: undefined,
                Notice: undefined,
                // The page's own slots have their own tests; this one is
                // about the information card.
                Aside: undefined,
              }}
            />
          }
        >
          <Route path='content' element={<div>Tab content</div>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}
function section(label: string) {
  return screen.getByRole('heading', { name: label }).closest('section')!;
}
beforeEach(() => {
  state.allowed = true;
  state.refused = [];
  state.save.mockReset();
});

it('groups named procurement references and dates, without repeating summary or system fields', () => {
  state.record = {
    id: 'record',
    orderNo: 'PO-001',
    status: 'draft',
    ownerId: 'u1',
    vendorId: 'v1',
    reason: 'other',
    description: 'New desks',
    estimatedTotal: 200,
    currency: 'USD',
  };
  show(purchaseOrderDomain);
  // No 申请信息 group, and no summary strip: the status and the estimate
  // lead 基本信息 (a draft has no approver yet), then 负责人; 部门 and 需求日期
  // read with what the order is for.
  expect(screen.queryByRole('heading', { name: 'groups.request' })).toBeNull();
  const basic = within(section('groups.basic'));
  expect(basic.getAllByRole('term').map((node) => node.textContent)).toEqual([
    'fields.status',
    'fields.estimatedTotal',
    'fields.owner',
    'fields.poReason',
    'fields.description',
    'fields.department',
    'fields.neededBy',
  ]);
  expect(basic.getByText('Alex')).toBeVisible();
  const purchase = within(section('groups.purchase'));
  expect(purchase.getByRole('link', { name: 'Acme Supply' })).toHaveAttribute(
    'href',
    '/vendors/v1',
  );
  expect(screen.getAllByText('fields.status')).toHaveLength(1);
  expect(screen.getAllByText('fields.estimatedTotal')).toHaveLength(1);
  expect(screen.getAllByText('fields.createdAt')).toHaveLength(1);
  expect(screen.queryByText('fields.cancelReason')).toBeNull();
  expect(
    within(section('groups.system'))
      .getAllByRole('term')
      .map((node) => node.textContent),
  ).toEqual(['fields.createdBy', 'fields.createdAt', 'fields.updatedAt']);
  // An order's 负责人 is its one person-field, shown once.
  expect(screen.getAllByText('fields.owner')).toHaveLength(1);
});

it('states the disposal plan while it is open and keeps its results read-only once executed', () => {
  state.record = {
    id: 'record',
    disposalNo: 'D-001',
    status: 'draft',
    method: 'scrap',
    reason: 'damaged',
    dataWipe: 'notRequired',
  };
  const view = show(disposalDomain);
  // How it will be carried out is part of the request, so the section reads
  // on a draft — but what only the execution can know does not.
  const plan = within(section('groups.execution'));
  expect(plan.getByText('fields.recipient')).toBeVisible();
  expect(plan.getByText('fields.dataWipe')).toBeVisible();
  // What only the execution can know waits for it, the executor included.
  expect(screen.queryByText('fields.disposedAt')).toBeNull();
  expect(screen.queryByText('fields.executedBy')).toBeNull();
  // Nothing is being wiped, so no method is asked for.
  expect(screen.queryByText('fields.wipeMethod')).toBeNull();
  fireEvent.doubleClick(screen.getByText('enums.disposalMethod.scrap'));
  expect(screen.getByLabelText('editor')).toBeVisible();
  view.unmount();
  state.record = {
    ...state.record,
    status: 'executed',
    disposedAt: '2026-09-17',
    executedById: 'u1',
  };
  show(disposalDomain);
  // As on a purchase order: 负责人 and 申请日期 are in 基本信息.
  expect(screen.queryByRole('heading', { name: 'groups.request' })).toBeNull();
  expect(within(section('groups.execution')).getByText('Alex')).toBeVisible();
  expect(screen.queryByText('fields.wipeMethod')).toBeNull();
  expect(screen.queryByTitle('common.doubleClickToEdit')).toBeNull();
});

it('asks the disposal recipient and the wipe answer as one row each', () => {
  const field = (key: string) =>
    DISPOSAL_FIELDS.find((entry) => entry.key === key)!;
  // One recipient row, answered with a vendor or with free text; the text
  // half is never a row or an editor of its own.
  expect(field('recipientVendorId').alternateField).toBe('recipientName');
  expect(field('recipientName').detail).toBe(false);
  expect(field('recipientName').form).toBe(false);
  // Wiped says how: the method is edited with the answer that calls for it,
  // so it can never be saved half given.
  const dependent = field('dataWipe').dependent;
  expect(dependent?.key).toBe('wipeMethod');
  expect(dependent?.required).toBe(true);
  expect(dependent?.when('wiped')).toBe(true);
  expect(dependent?.when('notRequired')).toBe(false);
  expect(field('wipeMethod').form).toBe(false);
});

it('shows a cancelled order reason without edit controls', () => {
  state.record = {
    id: 'record',
    orderNo: 'PO-002',
    status: 'cancelled',
    ownerId: 'u1',
    cancelReason: 'Budget cut',
  };
  show(purchaseOrderDomain);
  expect(screen.getByText('Alex')).toBeVisible();
  // Why it was cancelled reads in the summary strip, beside the status.
  expect(screen.getByText('Budget cut')).toBeVisible();
  expect(
    within(section('groups.purchase')).queryByText('Budget cut'),
  ).toBeNull();
  expect(screen.queryByTitle('common.doubleClickToEdit')).toBeNull();
  expect(screen.queryByTitle('common.clickToEdit')).toBeNull();
});

it('resolves the audit scope and multiple executors to readable names', () => {
  state.record = {
    id: 'record',
    name: 'Quarterly check',
    status: 'completed',
    ownerId: 'u1',
    executorIds: ['u1', 'u2'],
    scope: { locationIds: ['l1'], deviceIds: ['d1'] },
  };
  show(auditDomain);
  expect(screen.getByText('Alex, Morgan')).toBeVisible();
  expect(screen.getByText('Headquarters')).toBeVisible();
  expect(screen.getByText('Laptop 001')).toBeVisible();
  expect(screen.queryByTitle('common.doubleClickToEdit')).toBeNull();
});

it('keeps a draft read-only without update permission', () => {
  state.allowed = false;
  state.record = {
    id: 'record',
    orderNo: 'PO-002',
    status: 'draft',
    description: 'No editing',
  };
  show(purchaseOrderDomain);
  expect(screen.queryByTitle('common.doubleClickToEdit')).toBeNull();
});

it('keeps an order someone else raised read-only, all but its 负责人', () => {
  // The grant is not the whole rule: editing a purchase order belongs to the
  // person it names, the way submitting and withdrawing do. Handing it over
  // is the exception — anybody may, while it is open — so the 负责人 is the
  // one field offered.
  state.allowed = true;
  state.record = {
    id: 'record',
    orderNo: 'PO-003',
    status: 'draft',
    ownerId: 'u2',
    createdById: 'u2',
    description: 'Someone else asked for this',
  };
  show(purchaseOrderDomain);
  const editable = screen.queryAllByTitle('common.doubleClickToEdit');
  expect(editable).toHaveLength(1);
  expect(editable[0]?.textContent).not.toContain('Someone else asked for this');
});

// The key's own control asks the server; it has tests of its own.
const entitlement = { ...entitlementDomain, fieldDisplay: undefined };

/** Whether the field's row offers its editor. */
const offersEdit = (field: string): boolean =>
  within(screen.getByText(field).closest('dt')!.parentElement!).queryAllByRole(
    'button',
    { name: 'actions.edit' },
  ).length > 0;

it('offers no editor for a field the role may not write, and leaves the others', () => {
  state.record = {
    id: 'record',
    kind: 'subscription',
    name: 'Acme Suite',
    ownerId: 'u1',
    licensingModel: 'perUser',
    unitPrice: '154',
    currency: 'USD',
  };
  show(entitlement);
  expect(offersEdit('fields.unitPrice')).toBe(true);
  expect(offersEdit('fields.owner')).toBe(true);
  cleanup();
  state.refused = ['unitPrice'];
  show(entitlement);
  expect(offersEdit('fields.unitPrice')).toBe(false);
  expect(offersEdit('fields.owner')).toBe(true);
  cleanup();
  // The price is saved with its currency: refused one, refused both.
  state.refused = ['currency'];
  show(entitlement);
  expect(offersEdit('fields.unitPrice')).toBe(false);
});

it('starts the page afresh for the next record', () => {
  const Actions = () => {
    const [open, setOpen] = useState(false);
    return (
      <button type='button' onClick={() => setOpen(true)}>
        {open ? 'dialog open' : 'dialog closed'}
      </button>
    );
  };
  const domain = { ...entitlement, Actions };
  state.record = { id: 'e1', kind: 'subscription', name: 'Acme Suite' };
  render(
    <MemoryRouter initialEntries={['/records/e1']}>
      <Link to='/records/e2'>Next</Link>
      <Routes>
        <Route
          path='/records/:id'
          element={<DomainDetailPage domain={domain} />}
        />
      </Routes>
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'dialog closed' }));
  expect(screen.getByRole('button', { name: 'dialog open' })).toBeVisible();
  fireEvent.click(screen.getByRole('link', { name: 'Next' }));
  expect(screen.getByRole('button', { name: 'dialog closed' })).toBeVisible();
});
