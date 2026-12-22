import type { AppClientBadge } from '@nocobase/app-client';

import { useDeviceReview } from './device-sync.js';

/**
 * The count beside MDM 核对 in the sidebar (2026-12-22): what waits there —
 * differences, only in MDM, only in the register — as its own tabs count
 * them, and as the device list's button counted them before the page had a
 * menu entry. Nothing until all three are read, so it does not climb.
 */
export function useDeviceSyncBadge(): AppClientBadge | undefined {
  const checks = useDeviceReview('checks');
  const unregistered = useDeviceReview('unregistered');
  const unmanaged = useDeviceReview('unmanaged');
  const parts = [checks.data, unregistered.data, unmanaged.data];
  if (!parts.every(Boolean)) return undefined;
  const count = parts.reduce((sum, rows) => sum + (rows?.length ?? 0), 0);
  return count > 0 ? { count } : undefined;
}
