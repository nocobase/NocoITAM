// What the permission check (./content.tsx) needs from the Authorization plugin that the plugin does not export:
// copied from @nocobase/app-plugin-authorization@1.0.0-beta.46 (client/settings/localized-text.ts, shared.tsx,
// data-rule-kinds.ts and the `DataRule` type of default-access-model.ts), only the parts the check uses, unchanged.
import { ApiClientError } from '@nocobase/app-client';
import {
  AUTHORIZATION_NAMESPACE,
  type LocalizedText,
} from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';
import { Link } from 'react-router';

import { Alert, AlertDescription } from '#components/ui/alert';
import { Button } from '#components/ui/button';
import { Skeleton } from '#components/ui/skeleton';
import { ListRecoveryError } from '#hooks/use-table-url-state';

/** Translates a title that names its own namespace, or the plugin's when it names none. */
export function useLocalizedText(): (value: LocalizedText) => string {
  const { t } = useTranslation(AUTHORIZATION_NAMESPACE);
  return (value) =>
    typeof value === 'string'
      ? value
      : t(value.key, {
          ns: value.ns,
          defaultValue: value.defaultValue ?? value.key,
        });
}

/** Shows a translated settings error and the supported recovery action. */
export function SettingsError({
  error,
}: {
  readonly error: unknown;
}): ReactElement | null {
  const { t } = useTranslation(AUTHORIZATION_NAMESPACE);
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
  const { t } = useTranslation(AUTHORIZATION_NAMESPACE);
  return (
    <div aria-label={t('settings.loading')} className='flex flex-col gap-3'>
      <Skeleton className='h-10 w-full' />
      <Skeleton className='h-20 w-full' />
      <Skeleton className='h-20 w-full' />
    </div>
  );
}

/** A kind of data rule: a rule plugin's `/api/authorization/<path>` surface. */
export interface DataRuleKind {
  /** The rule tab's key and the `?rule=` value, such as `sharing-rules`. */
  readonly key: string;
  /** The route prefix under `/api/authorization`, such as `sharingRules`. */
  readonly path: string;
  /** The locale block under `settings.` holding this kind's own texts. */
  readonly texts: 'defaultAccess' | 'sharingRules' | 'restrictionRules';
  /** The rule names the people it applies to. */
  readonly subjects: boolean;
}

export const RULE_KINDS: readonly DataRuleKind[] = [
  {
    key: 'default-access',
    path: 'defaultAccess',
    texts: 'defaultAccess',
    subjects: false,
  },
  {
    key: 'sharing-rules',
    path: 'sharingRules',
    texts: 'sharingRules',
    subjects: true,
  },
  {
    key: 'restriction-rules',
    path: 'restrictionRules',
    texts: 'restrictionRules',
    subjects: true,
  },
];

/** A data rule of any kind, as far as the check reads one. */
export interface DataRule {
  readonly key: string;
  readonly resource: { readonly type: string; readonly id: string };
  readonly actions: readonly { readonly action: string }[];
  readonly title?: string | { readonly key: string; readonly ns: string };
  readonly subjects?: readonly { readonly type: string; readonly id: string }[];
}
