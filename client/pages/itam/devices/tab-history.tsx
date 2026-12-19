import type { ReactElement } from 'react';
import { useOutletContext, useParams } from 'react-router';

import { HistoryTimeline } from '@/components/itam/history-timeline';
import { DEVICES_PATH } from '@/lib/itam/device-api';
import { DEVICE_FIELDS } from '@/lib/itam/devices';

// Each of a device's tabs is its own module (2026-12-19), so a tab loads
// only what it shows: the history's timeline and comments were in every tab.
export default function DeviceHistoryTab(): ReactElement {
  const { id = '' } = useParams();
  const { keyLabels } = useOutletContext<{
    keyLabels: Readonly<Record<string, string>>;
  }>();
  return (
    <HistoryTimeline
      path={DEVICES_PATH}
      id={id}
      fields={DEVICE_FIELDS}
      keyLabels={keyLabels}
    />
  );
}
