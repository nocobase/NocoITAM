import { usePasswordResetCapability } from '@nocobase/app-plugin-authentication/client';
import { usePasswordResetRequest } from '@nocobase/app-plugin-authentication/client/actions';
import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';
import { Link } from 'react-router';

import { PasswordResetRequestForm } from '#extensions/nocobase-auth-forms/password-reset-request-form';

import { AuthPage } from './shared.js';
import { PasswordResetStatus } from './password-reset-status.js';

export default function ForgotPasswordPage(): ReactElement {
  const { t } = useTranslation();
  const request = usePasswordResetRequest();
  const capability = usePasswordResetCapability();

  return (
    <AuthPage
      description={
        capability.data?.passwordResetAvailable === false
          ? ''
          : t('auth.forgotDescription')
      }
      title={t('auth.forgotTitle')}
    >
      <PasswordResetStatus
        capability={capability}
        unavailable={
          <p className='text-center text-sm text-muted-foreground'>
            {t('auth.rememberPassword')}{' '}
            <Link to='/login'>{t('auth.signIn')}</Link>
          </p>
        }
      >
        <PasswordResetRequestForm
          error={request.error?.message}
          footer={
            <>
              {t('auth.rememberPassword')}{' '}
              <Link to='/login'>{t('auth.signIn')}</Link>
            </>
          }
          labels={{
            email: t('auth.email'),
            submit: t('auth.sendResetLink'),
            submitting: t('auth.sending'),
            success: t('auth.resetSent'),
          }}
          onSubmit={request.submit}
          submitting={request.isPending}
          success={request.isSuccess}
        />
      </PasswordResetStatus>
    </AuthPage>
  );
}
