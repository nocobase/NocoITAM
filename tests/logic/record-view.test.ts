import { expect, it } from 'vitest';

import { DEVICES_PATH } from '../../client/lib/itam/device-api.js';
import { ENTITLEMENTS_PATH } from '../../client/lib/itam/entitlements.js';
import { MASTER_DATA } from '../../client/lib/itam/master-data.js';
import {
  AUDITS_PATH,
  DISPOSALS_PATH,
  REPAIRS_PATH,
} from '../../client/lib/itam/operations.js';
import { PURCHASE_ORDERS_PATH } from '../../client/lib/itam/procurement.js';
import {
  DOMAIN_VIEWS,
  MASTER_VIEWS,
  recordTarget,
} from '../../client/lib/itam/record-view.js';
import {
  STOCK_I18N,
  STOCK_KINDS,
  STOCK_PATH,
  STOCK_ROUTES,
} from '../../client/lib/itam/stock.js';

/**
 * The shell's table of record links is written out, so every page does not
 * download the domains' field definitions (2026-12-19). It must still say
 * what those modules say.
 */
it('names every record kind as its own module does', () => {
  expect(DOMAIN_VIEWS).toEqual([
    {
      collection: 'devices',
      path: DEVICES_PATH,
      route: 'devices',
      i18n: 'devices',
    },
    ...STOCK_KINDS.map((kind) => ({
      collection: 'stockItems',
      path: STOCK_PATH,
      route: STOCK_ROUTES[kind],
      i18n: STOCK_I18N[kind],
    })),
    {
      collection: 'entitlements',
      path: ENTITLEMENTS_PATH,
      route: 'entitlements',
      i18n: 'entitlements',
    },
    {
      collection: 'purchaseOrders',
      path: PURCHASE_ORDERS_PATH,
      route: 'purchases',
      i18n: 'procurement',
    },
    {
      collection: 'auditTasks',
      path: AUDITS_PATH,
      route: 'audits',
      i18n: 'audits',
    },
    {
      collection: 'disposals',
      path: DISPOSALS_PATH,
      route: 'disposals',
      i18n: 'disposals',
    },
    {
      collection: 'repairs',
      path: REPAIRS_PATH,
      route: 'repairs',
      i18n: 'repairs',
    },
  ]);
  expect(MASTER_VIEWS).toEqual(
    MASTER_DATA.map(({ name, route, i18n }) => ({
      collection: name,
      route,
      i18n,
    })),
  );
});

it('opens master data and domain records, and nothing else', () => {
  expect(recordTarget('/software-products/7')).toMatchObject({
    collection: 'softwareProducts',
    path: 'itam/master/softwareProducts',
    id: '7',
  });
  expect(recordTarget('/consumables/3?tab=history')).toMatchObject({
    collection: 'stockItems',
    path: 'itam/stock',
    i18n: 'consumables',
  });
  expect(recordTarget('/settings/flows')).toBeUndefined();
  expect(recordTarget('/devices')).toBeUndefined();
});
