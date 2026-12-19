// Ejected from @nocobase/app-plugin-authorization@1.0.0-beta.46: client/settings/permission-check.tsx (sha256:cb000ca22852) units: settingsPermissionCheck
import type { ReactElement } from 'react';
import { useTranslation } from '@nocobase/i18n/client';
// Application change (ITAM, 2026-12-18): the application's copy of the plugin's content, which also lists page
// access and data tables and shows the fields a field-limited read reaches (client/pages/settings/permission-check/).
import { PermissionCheckContent } from '../../../../pages/settings/permission-check/content.js';

/** Composes the permission check page. */
export default function PermissionCheckPage(): ReactElement {
  const { t } = useTranslation('@nocobase/app-plugin-authorization');
  return <PermissionCheckContent t={t} />;
}
