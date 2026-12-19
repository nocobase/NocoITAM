import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';
import { useParams } from 'react-router';

import { DeviceDisposalsList } from '@/components/itam/device-disposals-list';
import { DevicePurchaseOrderList } from '@/components/itam/device-documents';
import { RepairsList } from '@/components/itam/repairs-list';
import { TabSection } from '@/components/itam/tab-section';
import {
  useItamRecord,
  useRelatedCounts,
  type ItamRecord,
} from '@/lib/itam/api';
import { DEVICES_PATH } from '@/lib/itam/device-api';
import { useDeviceDisposals } from '@/lib/itam/device-disposals';
import { text } from '@/lib/itam/format';
import { REPAIRS_PATH } from '@/lib/itam/operations';
import { useCollectionPermissions } from '@/lib/itam/permissions';

/**
 * The documents raised around the device: the order it came in on, its
 * repairs and its disposals. Disposals need
 * their own read access.
 */
export default function DeviceDocumentsTab(): ReactElement {
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const device = useItamRecord<ItamRecord>(DEVICES_PATH, id);
  const purchaseOrderId = text(device.data?.purchaseOrderId) || null;
  const disposalPermissions = useCollectionPermissions('disposals', ['read']);
  const [repairCount] = useRelatedCounts([
    { path: REPAIRS_PATH, query: { filter: { deviceId: id } } },
  ]);
  const disposals = useDeviceDisposals(id, Boolean(disposalPermissions.read));
  return (
    <div className='space-y-6'>
      <TabSection
        title={t('tabs.purchaseOrders')}
        count={device.data ? (purchaseOrderId ? 1 : 0) : undefined}
        empty={t('devices.noPurchaseOrder')}
      >
        <DevicePurchaseOrderList purchaseOrderId={purchaseOrderId} />
      </TabSection>
      <TabSection
        title={t('tabs.repairs')}
        count={repairCount}
        empty={t('devices.noRepairs')}
      >
        {/* The page header carries 完成维修 for the repair in progress. */}
        <RepairsList deviceId={id} completable={false} />
      </TabSection>
      {disposalPermissions.read ? (
        <TabSection
          title={t('tabs.disposals')}
          count={disposals.data?.length}
          empty={t('disposals.noneForDevice')}
        >
          <DeviceDisposalsList deviceId={id} />
        </TabSection>
      ) : null}
    </div>
  );
}
