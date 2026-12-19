// The Authorization plugin's settings error and loading placeholder, copied from
// @nocobase/app-plugin-authorization@1.0.0-beta.46 (client/settings/shared.tsx) for the permission check
// (./content.tsx), which the plugin does not export; only what the check uses.
import { ApiClientError } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';
import { Link } from 'react-router';

import { Alert, AlertDescription } from '#components/ui/alert';
import { Button } from '#components/ui/button';
import { Skeleton } from '#components/ui/skeleton';
import { ListRecoveryError } from '#hooks/use-table-url-state';

/** Shows a translated settings error and the supported recovery action. */
export function SettingsError({
  error,
}: {
  readonly error: unknown;
}): ReactElement | null {
  const { t } = useTranslation('@nocobase/app-plugin-authorization');
  if (!error) return null;
  const status: unknown =
    typeof error === 'object' && error !== null
      ? Reflect.get(error, 'status')
      : undefined;
  return (
    <Alert variant='destructive'>
      <AlertDescription>
        {error instanceof ListRecoveryError
          ? error.message
          : t(
              status === 400
                ? 'settings.invalidRequest'
                : status === 401
                  ? 'settings.sessionEnded'
                  : status === 403
                    ? 'settings.denied'
                    : status === 404
                      ? 'settings.missing'
                      : status === 409
                        ? error instanceof ApiClientError &&
                          error.reason === 'USER_IDENTITY_CONFLICT'
                          ? 'settings.identityConflict'
                          : 'settings.conflict'
                        : 'settings.failed',
            )}
        {status === 401 && (
          <Button
            variant='outline'
            nativeButton={false}
            render={<Link to='/login' />}
          >
            {t('settings.signInAgain')}
          </Button>
        )}
      </AlertDescription>
    </Alert>
  );
}

/** Provides a loading placeholder for a settings editor. */
export function SettingsLoading(): ReactElement {
  const { t } = useTranslation('@nocobase/app-plugin-authorization');
  return (
    <div aria-label={t('settings.loading')} className='flex flex-col gap-3'>
      <Skeleton className='h-10 w-full' />
      <Skeleton className='h-20 w-full' />
      <Skeleton className='h-20 w-full' />
    </div>
  );
}
