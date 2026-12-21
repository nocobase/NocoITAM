import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement, ReactNode } from 'react';

import { NocoItamLogo } from '#components/brand-logo';
import { AuthSplitLayout } from '#extensions/nocobase-auth-split-layout/auth-split-layout';
import { useShellConfig } from '#lib/shell-config';

import { ThemedLogo } from '../../layouts/components/app-brand.js';

import { ActivityPanel } from './activity-panel.js';
import './auth-page.css';

export interface AuthPageProps {
  readonly title: ReactNode;
  readonly description: ReactNode;
  readonly children: ReactNode;
}

/**
 * The frame every sign-in, sign-up and password page shares: the form on the left, and on wide screens ITAM at work
 * on the right (`ActivityPanel`, 2026-10-16: a joiner's laptop from request to in use, as NocoCRM's sign-in page shows
 * a deal), in place of the template's NocoBase brand panel.
 */
export function AuthPage({
  children,
  description,
  title,
}: AuthPageProps): ReactElement {
  const { t } = useTranslation();
  // The square mark and the title of `client.app`, as in the collapsed sidebar.
  const { brand } = useShellConfig();
  return (
    <AuthSplitLayout
      aside={<ActivityPanel />}
      asideLabel={t('auth.about')}
      className='auth-page'
      description={description}
      // Application change (ITAM, 2026-10-19, as NocoCRM's): the official
      // lockup with the application's name, unless the deployment configures a
      // logo of its own (`client.app.logo`), which shows with its title.
      logo={
        brand.customLogo ? (
          <ThemedLogo
            alt=''
            dark={brand.logo.markDark}
            fallback={<span aria-hidden />}
            light={brand.logo.mark}
          />
        ) : undefined
      }
      name={
        brand.customLogo ? (
          brand.title
        ) : (
          <NocoItamLogo
            role='img'
            aria-label={t('app.title')}
            className='h-6 w-auto'
          />
        )
      }
      title={title}
    >
      {children}
    </AuthSplitLayout>
  );
}
