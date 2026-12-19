import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';
import { useParams } from 'react-router';

import { DeviceListEmbed } from '@/components/itam/device-list-embed';
import {
  EntitlementSeatsList,
  StockHoldingsList,
} from '@/components/itam/holdings-lists';
import { TabSection } from '@/components/itam/tab-section';
import {
  useDevicesHeldCount,
  useEntitlementSeats,
  useStockHoldings,
} from '@/lib/itam/holdings';

/** What the device carries: installed components, entitlement seats and devices assigned to it. */
export default function DeviceRelatedTab(): ReactElement {
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const components = useStockHoldings('device', id, 'component');
  const seats = useEntitlementSeats('device', id);
  const devicesHeld = useDevicesHeldCount(id);
  // Each section heading shows its share of the tab's count.
  return (
    <div className='space-y-6'>
      {/* Devices assigned to this one (a cabinet, a spare box) come first,
          as on a person's holdings. */}
      <TabSection title={t('tabs.devices')} count={devicesHeld}>
        <DeviceListEmbed filter={{ assigneeType: 'device', assigneeId: id }} />
      </TabSection>
      <TabSection title={t('tabs.components')} count={components.data?.length}>
        <StockHoldingsList
          holderType='device'
          holderId={id}
          kind='component'
          takeBack
        />
      </TabSection>
      <TabSection title={t('entitlements.object')} count={seats.data?.length}>
        <EntitlementSeatsList holderType='device' holderId={id} />
      </TabSection>
    </div>
  );
}
