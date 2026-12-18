import { Button } from '#components/ui/button';
import { AuthFormStatus } from '#extensions/nocobase-auth-forms/form-parts';
import type { usePasswordResetCapability } from '@nocobase/app-plugin-authentication/client';
import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement, ReactNode } from 'react';

export function PasswordResetStatus({
  capability,
  children,
  unavailable,
}: {
  readonly capability: ReturnType<typeof usePasswordResetCapability>;
  readonly children: ReactElement;
  readonly unavailable: ReactNode;
}) {
  const { t } = useTranslation();
  return capability.isPending ? (
    <div
      className='h-48 animate-pulse rounded-md bg-muted'
      aria-label={t('auth.loading')}
    />
  ) : capability.isError ? (
    <div className='space-y-4'>
      <AuthFormStatus type='error'>
        {t('auth.capabilityLoadFailed')}
      </AuthFormStatus>
      <Button variant='outline' onClick={() => void capability.refetch()}>
        {t('auth.retry')}
      </Button>
    </div>
  ) : capability.data?.passwordResetAvailable !== true ? (
    <div className='space-y-4'>
      <AuthFormStatus type='error'>
        {t('auth.passwordResetUnavailable')}
      </AuthFormStatus>
      {unavailable}
    </div>
  ) : (
    children
  );
}
