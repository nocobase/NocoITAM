import type { ReactElement } from 'react';
import { Navigate } from 'react-router';

/**
 * Notifications are the in-app plugin's inbox page (`/inbox`, 2026-12-21).
 * Links written before still lead here, and on to it.
 */
export default function NotificationsPage(): ReactElement {
  return <Navigate to='/inbox' replace />;
}
